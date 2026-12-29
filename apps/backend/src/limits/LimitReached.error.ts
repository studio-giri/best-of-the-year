import { Data } from "effect";
import type { LimitName } from "./limits.ts";

/** The named limit has no slot left. Handlers translate it to an API error. */
export class LimitReached extends Data.TaggedError("LimitReached")<{
	readonly limitName: LimitName;
}> {}
