import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";
import { Cause, Effect, Option } from "effect";

/**
 * Die on a failed query, keeping its text and the kind of failure but not the
 * values it carried. Use it for queries that bind data the logs must never hold.
 */
export function dieWithoutParams(
	error: EffectDrizzleQueryError,
): Effect.Effect<never> {
	// The driver's own error is dropped too: its message can quote a value.
	const sqlError = Cause.isCause(error.cause)
		? Option.getOrUndefined(Cause.findErrorOption(error.cause))
		: undefined;
	const reason = (
		sqlError as
			| {
					reason?: {
						_tag?: string;
					};
			  }
			| undefined
	)?.reason?._tag;

	return Effect.die(
		new Error(`Failed query (${reason ?? "unknown reason"}): ${error.query}`),
	);
}
