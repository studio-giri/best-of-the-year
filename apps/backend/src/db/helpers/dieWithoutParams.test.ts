import { expect, test } from "bun:test";
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";
import { Cause, Effect } from "effect";
import { dieWithoutParams } from "./dieWithoutParams.ts";

test("keeps the query and the reason, and none of the bound values", async () => {
	const exit = await Effect.runPromiseExit(
		dieWithoutParams(
			new EffectDrizzleQueryError({
				query: "select $1",
				params: [
					"203.0.113.7",
				],
				cause: Cause.fail({
					reason: {
						_tag: "ConnectionError",
					},
					message: "could not bind 203.0.113.7",
				}),
			}),
		),
	);

	const logged = exit._tag === "Failure" ? Cause.pretty(exit.cause) : "";
	expect(logged).toContain("select $1");
	expect(logged).toContain("ConnectionError");
	expect(logged).not.toContain("203.0.113.7");
});
