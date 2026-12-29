import { Schema } from "effect";

/**
 * This address already received as many recovery links as it can for a while, so
 * no other was sent. The links it received still work. Served as HTTP 429.
 */
export class RecoveryLinksAlreadySent extends Schema.TaggedError<RecoveryLinksAlreadySent>()(
	"RecoveryLinksAlreadySent",
	{},
) {}
