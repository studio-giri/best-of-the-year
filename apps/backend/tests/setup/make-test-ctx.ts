import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { RecoveryVolumeAlertProps } from "@boty/emails/recoveryVolumeAlert";
import { Effect, Layer, Option, Redacted } from "effect";
import { HttpRouter, HttpServer, HttpServerRequest } from "effect/http";
import { IpNetwork } from "effect/net";
import { Pool } from "pg";
import { makePgClientLayer } from "../../src/db/PgClient.ts";
import { type PgDrizzle, PgDrizzleLive } from "../../src/db/PgDrizzle.ts";
import { Env } from "../../src/env.ts";
import { HttpApiHandlersLive } from "../../src/http.ts";
import { Mailer, type SendOwnerLinkArgs } from "../../src/mailer/Mailer.ts";
import { TrustedProxiesLive } from "../../src/network/TrustedProxies.ts";

const MIGRATIONS_DIR = join(import.meta.dir, "../../drizzle");

// Fixed frontend origin the test Env hands the handler, so recovery-link URL
// assertions are deterministic.
const TEST_APP_BASE_URL = "http://app.test";

// The one proxy the test Env trusts, and a daily alert threshold low enough to reach.
const TEST_TRUSTED_PROXY = "10.0.0.1/32";
const TEST_ALERT_THRESHOLD = 5;

/** Test-only request header standing for the address of the socket peer. */
export const SOCKET_ADDRESS_HEADER = "x-test-socket-address";

/**
 * Spin up a fully isolated test environment for one test suite.
 *
 * Each call creates a brand-new PostgreSQL schema, runs all Drizzle migrations
 * into it, wires up the Effect HTTP app against that schema, and returns a
 * fetch-compatible handler plus helpers for seeding/asserting DB state.
 *
 * Isolation guarantee: because every suite gets its own schema, test suites can
 * run in parallel without interfering with each other or the development database.
 */
export async function makeTestCtx() {
	// biome-ignore lint/complexity/useLiteralKeys: noPropertyAccessFromIndexSignature requires bracket notation
	const databaseUrl = process.env["DATABASE_URL"];
	if (!databaseUrl) throw new Error("DATABASE_URL is not set");

	/**
	 * Generate a unique schema name for this suite so parallel runs never share
	 * tables. UUIDs contain hyphens which are not valid in unquoted identifiers,
	 * so we strip them before embedding in the name.
	 */
	const schemaName = `test_${randomUUID().replace(/-/g, "")}`;

	/**
	 * Create the isolated schema and run all migrations into it via a temporary
	 * raw pg connection. We use a raw Pool here (not the Effect layer) because
	 * this setup runs before the Effect runtime exists. Migration files are applied
	 * in alphabetical order, which matches Drizzle's own ordering convention.
	 */
	const setupPool = new Pool({
		connectionString: databaseUrl,
	});
	const client = await setupPool.connect();
	try {
		await client.query(`CREATE SCHEMA "${schemaName}"`);
		await client.query(`SET search_path = "${schemaName}", public`);

		/**
		 * Drizzle v1 lays each migration out as its own timestamped directory
		 * containing a `migration.sql`. Apply them in directory-name order, which
		 * is the timestamp prefix — Drizzle's own ordering convention.
		 */
		const migrationFiles = readdirSync(MIGRATIONS_DIR, {
			withFileTypes: true,
		})
			.filter((entry) => entry.isDirectory())
			.map((entry) => join(MIGRATIONS_DIR, entry.name, "migration.sql"))
			.sort();
		for (const file of migrationFiles) {
			/**
			 * Drizzle-kit qualifies FK references with "public" which bypasses
			 * search_path — rewrite them to target the isolated test schema
			 */
			const sql = readFileSync(file, "utf-8").replaceAll(
				'"public".',
				`"${schemaName}".`,
			);
			await client.query(sql);
		}
	} finally {
		// Always release the client and close the pool, even if migrations fail,
		// so we don't leave dangling connections.
		client.release();
		await setupPool.end();
	}

	/**
	 * Build a DB Layer that always routes queries to the isolated schema. We
	 * encode the schema as a `search_path` connection option in the URL so that
	 * every connection opened by the Effect pool inherits it automatically —
	 * no need to SET search_path manually on each query.
	 */
	const testUrl = new URL(databaseUrl);
	if (testUrl.searchParams.get("options")) {
		throw new Error("Database URL already have options");
	}
	testUrl.searchParams.set("options", `-c search_path=${schemaName},public`);
	const TestDbLive = makePgClientLayer(Redacted.make(testUrl.toString()));

	/**
	 * Test Env: the handler reads only `appBaseUrl` from it (the DB connection
	 * comes from TestDbLive, not from here), so `databaseUrl` is a placeholder.
	 * Supplying a hand-built Env keeps the suite off process-level config.
	 */
	const TestEnv = Layer.succeed(Env, {
		databaseUrl: Redacted.make(testUrl.toString()),
		appBaseUrl: TEST_APP_BASE_URL,
		trustedProxies: [
			IpNetwork.fromStringUnsafe(TEST_TRUSTED_PROXY),
		],
		recoveryAlertThreshold: TEST_ALERT_THRESHOLD,
	});

	/**
	 * Capturing Mailer: instead of dispatching (or logging) a send, record each
	 * call so tests can assert the recipient and the composed link URL. The array
	 * is closed over and returned below.
	 */
	const mailerCalls: SendOwnerLinkArgs[] = [];
	const alertCalls: RecoveryVolumeAlertProps[] = [];
	// Set one to make the matching send fail, as an unreachable SMTP server would.
	const mailerFailures = {
		ownerLink: false,
		alert: false,
	};
	// Runs during an owner link send, which waits for it: a slow SMTP server.
	const mailerHooks: {
		duringOwnerLink?: (() => Promise<void>) | undefined;
	} = {};
	const TestMailer = Layer.succeed(Mailer, {
		sendOwnerLink: (args) =>
			Effect.promise(async () => {
				await mailerHooks.duringOwnerLink?.();
				if (mailerFailures.ownerLink) {
					throw new Error("SMTP is down");
				}
				mailerCalls.push(args);
			}),
		sendRecoveryVolumeAlert: (args) =>
			Effect.sync(() => {
				if (mailerFailures.alert) {
					throw new Error("SMTP is down");
				}
				alertCalls.push(args);
			}),
	});

	/**
	 * Assemble the full application Layer: PgDrizzle is request-scoped in v4's
	 * HttpRouter (provideRequest); the PgClient, Env, Mailer and platform services
	 * (HttpServer.layerServices) are regular layers.
	 */
	const TestAppLayer = Layer.mergeAll(
		HttpApiHandlersLive,
		TrustedProxiesLive.pipe(Layer.provide(TestEnv)),
	).pipe(
		HttpRouter.provideRequest(
			Layer.mergeAll(PgDrizzleLive, TestEnv, TestMailer),
		),
		Layer.provide(TestDbLive),
		Layer.provide(HttpServer.layerServices),
	);

	/**
	 * Convert the Effect Layer into a plain fetch-compatible handler. `app.handler`
	 * accepts a standard Request and returns a Response, so tests can call it
	 * directly without spinning up a real HTTP server.
	 */
	const app = HttpRouter.toWebHandler(TestAppLayer, {
		disableLogger: true,
		// There is no socket here, so a test says which address it connects from
		middleware: (httpEffect) =>
			Effect.updateService(
				httpEffect,
				HttpServerRequest.HttpServerRequest,
				(request) =>
					request.modify({
						remoteAddress: Option.fromNullishOr(
							request.headers[SOCKET_ADDRESS_HEADER],
						),
					}),
			),
	});

	/**
	 * Helper that lets tests run arbitrary Drizzle effects against the isolated
	 * schema — useful for seeding rows before a request or asserting DB state
	 * after one. Wires the same DB layer used by the app so both share the same
	 * schema context.
	 */
	const runDb = <A, E>(effect: Effect.Effect<A, E, PgDrizzle>) =>
		effect.pipe(
			Effect.provide(PgDrizzleLive),
			Effect.provide(TestDbLive),
			Effect.runPromise,
		);

	/**
	 * Tear down everything created by this function: dispose the HTTP handler
	 * (closes its internal connection pool), then drop the isolated schema and
	 * all its tables in one CASCADE so nothing lingers in the database.
	 *
	 * We use a raw Pool here (not the Effect layer) for the same reason as
	 * setup: the Effect runtime has already been torn down at this point.
	 */
	const cleanup = async () => {
		await app.dispose();
		const teardownPool = new Pool({
			connectionString: databaseUrl,
		});
		await teardownPool.query(`DROP SCHEMA "${schemaName}" CASCADE`);
		await teardownPool.end();
	};

	return {
		handler: app.handler,
		runDb,
		cleanup,
		// Recovery-request assertions read these: the captured Mailer calls and
		// the frontend origin the emailed link is built from.
		mailerCalls,
		alertCalls,
		mailerFailures,
		mailerHooks,
		appBaseUrl: TEST_APP_BASE_URL,
	};
}
