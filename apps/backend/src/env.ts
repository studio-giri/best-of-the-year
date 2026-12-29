import { Config, Context, Effect, Layer, Redacted, Schema } from "effect";
import type { IpNetwork } from "effect/net";

interface EnvShape {
	readonly databaseUrl: Redacted.Redacted<string>;
	readonly appBaseUrl: string;
	readonly trustedProxies: ReadonlyArray<IpNetwork.IpNetwork>;
	readonly recoveryAlertThreshold: number;
}

export class Env extends Context.Service<Env, EnvShape>()("Env") {
	static readonly Live = Layer.effect(
		Env,
		Effect.gen(function* () {
			/**
			 * Read the connection string redacted-from-birth: the secret can never
			 * be logged or inspected; reaching it requires an explicit (greppable)
			 * Redacted.value call.
			 */
			const databaseUrl = yield* Config.Redacted("DATABASE_URL");

			/**
			 * Fail fast on malformed URLs at startup, without storing — or echoing
			 * in the error — the raw value (it carries the password)
			 */
			yield* Effect.try({
				try: () => new URL(Redacted.value(databaseUrl)),
				catch: () => new Error("DATABASE_URL is not a valid URL"),
			});

			/**
			 * Frontend origin the backend prepends to emailed recovery links. Plain
			 * (not redacted): it is a public URL, never a secret, and it is embedded
			 * verbatim into user-facing links.
			 */
			const appBaseUrl = yield* Config.String("APP_BASE_URL");

			/**
			 * Networks of the proxies allowed to say who the client is, in CIDR
			 * notation. None by default: a forwarding header can be forged.
			 */
			const trustedProxies = yield* Config.Array(
				Schema.IpNetworkFromString,
				"TRUSTED_PROXIES",
			).pipe(Config.withDefault([]));

			/**
			 * Number of recovery emails in a day past which the operator is alerted
			 */
			const recoveryAlertThreshold = yield* Config.Int(
				"RECOVERY_ALERT_THRESHOLD",
			).pipe(Config.withDefault(200));

			return {
				databaseUrl,
				appBaseUrl,
				trustedProxies,
				recoveryAlertThreshold,
			};
		}),
	);
}
