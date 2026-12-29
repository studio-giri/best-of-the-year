import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { Effect } from "effect";
import { hashToken } from "../../../src/crypto/hashToken.ts";
import { PgDrizzle } from "../../../src/db/PgDrizzle.ts";
import { listsTable } from "../../../src/db/schema/lists.table.ts";
import { recoveryTokensTable } from "../../../src/db/schema/recovery-tokens.table.ts";
import { newList } from "../../fixtures/list.fixture.ts";
import { makeTestCtx } from "../../setup/make-test-ctx.ts";

type Ctx = Awaited<ReturnType<typeof makeTestCtx>>;

const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

/**
 * POST a recovery request and return the parsed response plus status. The body
 * is either the honest outcome (200) or a validation rejection code (422).
 */
async function recover(ctx: Ctx, email: string, language?: string) {
	const res = await ctx.handler(
		new Request("http://localhost/recover/request", {
			method: "POST",
			headers: {
				"content-type": "application/json",
			},
			body: JSON.stringify(
				language === undefined
					? {
							email,
						}
					: {
							email,
							language,
						},
			),
		}),
	);
	const json = (await res.json()) as {
		outcome?: string;
		code?: string;
		email?: string;
	};
	return {
		status: res.status,
		json,
	};
}

/** Seed one list with a known email; returns its id. */
function seedList(ctx: Ctx, email: string) {
	return ctx.runDb(
		Effect.gen(function* () {
			const db = yield* PgDrizzle;
			const rows = yield* db
				.insert(listsTable)
				.values({
					...newList(),
					email,
				})
				.returning({
					id: listsTable.id,
				});
			const row = rows[0];
			if (!row) {
				throw new Error("seed insert returned no row");
			}
			return row.id;
		}),
	);
}

/** All recovery_tokens rows currently in the isolated schema. */
function allRecoveryTokens(ctx: Ctx) {
	return ctx.runDb(
		Effect.gen(function* () {
			const db = yield* PgDrizzle;
			return yield* db.select().from(recoveryTokensTable);
		}),
	);
}

describe("POST /recover/request (request recovery)", () => {
	let ctx: Ctx;

	beforeAll(async () => {
		ctx = await makeTestCtx();
	});

	afterAll(async () => {
		await ctx?.cleanup();
	});

	// The suite shares one schema, so reset before each test — clear the lists
	// table (recovery tokens cascade via the FK) and the captured Mailer calls.
	// This is what lets the row-count and Mailer-call assertions ("exactly one",
	// "two distinct") stand on their own, in any order or run alone.
	beforeEach(async () => {
		await ctx.runDb(
			Effect.gen(function* () {
				const db = yield* PgDrizzle;
				yield* db.delete(listsTable);
			}),
		);
		ctx.mailerCalls.length = 0;
	});

	// A blank / whitespace-only email is refused as email_empty, with no
	// lookup — no token row and no email dispatched.
	test.each([
		[
			"",
			"blank email",
		],
		[
			"   ",
			"whitespace email",
		],
	])("refuses %p as email_empty (%s) and runs no lookup", async (email) => {
		const { status, json } = await recover(ctx, email);
		expect(status).toBe(422);
		expect(json.code).toBe("email_empty");
		expect(await allRecoveryTokens(ctx)).toHaveLength(0);
		expect(ctx.mailerCalls).toHaveLength(0);
	});

	// A malformed / over-length email is refused as email_invalid, no lookup.
	test.each([
		[
			"foo@",
			"missing domain",
		],
		[
			`${"a".repeat(250)}@b.com`,
			"longer than 254 chars",
		],
		[
			"a@example.com, b@example.org",
			"several addresses",
		],
	])("refuses %p as email_invalid (%s) and runs no lookup", async (email) => {
		const { status, json } = await recover(ctx, email);
		expect(status).toBe(422);
		expect(json.code).toBe("email_invalid");
		expect(await allRecoveryTokens(ctx)).toHaveLength(0);
		expect(ctx.mailerCalls).toHaveLength(0);
	});

	// The email is matched ignoring letter case and surrounding whitespace, and the
	// link goes to the address as it was stored.
	test("matches case- and whitespace-insensitively", async () => {
		await seedList(ctx, "Paulin@x.com");

		const { status, json } = await recover(ctx, "  paulin@x.com ");

		expect(status).toBe(200);
		expect(json.outcome).toBe("sent");
		expect(await allRecoveryTokens(ctx)).toHaveLength(1);
		expect(ctx.mailerCalls.map((call) => call.to)).toEqual([
			"Paulin@x.com",
		]);
	});

	// U+212A (Kelvin sign) lowercases to "k", so this other address matches the
	// list. The link must still reach only the address the list was claimed with.
	test("never sends the link to a look-alike of the stored address", async () => {
		await seedList(ctx, "kim@example.com");

		await recover(ctx, "\u212Aim@example.com");

		expect(
			ctx.mailerCalls.filter(({ to }) => to !== "kim@example.com"),
		).toHaveLength(0);
	});

	// An email backing a list creates exactly one link (hash only, ~48h
	// expiry, unconsumed) and dispatches exactly one email carrying the raw token
	// in a /recover/consume/ link built from the configured origin. The response
	// body itself echoes neither the submitted email nor the raw token.
	test("issues one link and dispatches one email when the list exists", async () => {
		const listId = await seedList(ctx, "owner@example.com");

		const { status, json } = await recover(ctx, "owner@example.com");
		expect(status).toBe(200);
		expect(json.outcome).toBe("sent");

		const tokens = await allRecoveryTokens(ctx);
		expect(tokens).toHaveLength(1);
		const row = tokens[0];
		if (!row) {
			throw new Error("expected a recovery_tokens row");
		}
		expect(row.listId).toBe(listId);
		expect(row.consumedAt).toBeNull();
		expect(
			Math.abs(row.expiresAt.getTime() - (Date.now() + FORTY_EIGHT_HOURS_MS)),
		).toBeLessThan(60_000);

		expect(ctx.mailerCalls).toHaveLength(1);
		const call = ctx.mailerCalls[0];
		if (!call) {
			throw new Error("expected a Mailer call");
		}
		expect(call.to).toBe("owner@example.com");
		expect(call.url.startsWith(`${ctx.appBaseUrl}/recover/consume/`)).toBe(
			true,
		);

		// The link carries the RAW token; the DB holds only its hash. Verifying the
		// stored hash is the hash of the emailed token proves both at once.
		const rawToken = call.url.slice(
			`${ctx.appBaseUrl}/recover/consume/`.length,
		);
		expect(rawToken.length).toBeGreaterThan(20);
		expect(row.tokenHash).toBe(hashToken(rawToken));
		expect(row.tokenHash).not.toBe(rawToken);

		// Privacy: the "sent" confirmation body leaks neither the email nor the token.
		const sentBody = JSON.stringify(json);
		expect(sentBody).not.toContain("owner@example.com");
		expect(sentBody).not.toContain(rawToken);
	});

	// An email backing no list is refused as email_unknown (422), with no
	// link created and no email sent — and the refusal never echoes the address.
	test("refuses email_unknown without issuing or sending when no list exists", async () => {
		const { status, json } = await recover(ctx, "nobody@example.com");
		expect(status).toBe(422);
		expect(json.code).toBe("email_unknown");
		expect(await allRecoveryTokens(ctx)).toHaveLength(0);
		expect(ctx.mailerCalls).toHaveLength(0);
		// Privacy: the unknown-email refusal body never echoes the submitted email.
		expect(JSON.stringify(json)).not.toContain("nobody@example.com");
	});

	// Two requests create two distinct, independent links; neither dispatch
	// alters the other, and neither is consumed by issuing. This behaviour is
	// "request twice", so it is irreducibly two API calls.
	test("creates two distinct independent links when requested twice", async () => {
		await seedList(ctx, "twice@example.com");

		const first = await recover(ctx, "twice@example.com");
		const second = await recover(ctx, "twice@example.com");
		expect(first.json.outcome).toBe("sent");
		expect(second.json.outcome).toBe("sent");

		const tokens = await allRecoveryTokens(ctx);
		expect(tokens).toHaveLength(2);
		expect(tokens[0]?.tokenHash).not.toBe(tokens[1]?.tokenHash);
		for (const row of tokens) {
			expect(row.consumedAt).toBeNull();
		}

		expect(ctx.mailerCalls).toHaveLength(2);
		expect(ctx.mailerCalls[0]?.url).not.toBe(ctx.mailerCalls[1]?.url);
	});

	// The request's Language is forwarded to the mailer, so the email is written
	// in the Language the person is currently reading.
	test("forwards the request Language to the mailer", async () => {
		await seedList(ctx, "fr@example.com");

		const { status } = await recover(ctx, "fr@example.com", "fr");

		expect(status).toBe(200);
		expect(ctx.mailerCalls).toHaveLength(1);
		expect(ctx.mailerCalls[0]?.language).toBe("fr");
	});

	// A missing or unsupported Language never fails recovery — the email falls
	// back to English rather than the request being refused.
	test.each([
		[
			undefined,
			"absent",
		],
		[
			"de",
			"unsupported",
		],
		[
			"EN",
			"wrong case",
		],
	])("falls back to English when the Language is %p (%s)", async (language) => {
		await seedList(ctx, "fallback@example.com");

		const { status } = await recover(ctx, "fallback@example.com", language);

		expect(status).toBe(200);
		expect(ctx.mailerCalls[0]?.language).toBe("en");
	});
});
