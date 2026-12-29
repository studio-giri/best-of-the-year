import { Schema } from "effect";

/**
 * Too many of these requests came from the person's network lately. Many people
 * can share one network, so it says nothing about this person. Served as HTTP 429.
 */
export class NetworkLimitReached extends Schema.TaggedError<NetworkLimitReached>()(
	"NetworkLimitReached",
	{},
) {}
