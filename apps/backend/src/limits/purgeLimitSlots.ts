import { lte } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { PgDrizzle } from "../db/PgDrizzle.ts";
import { limitSlotsTable } from "../db/schema/limit-slots.table.ts";
import { LIMIT_WINDOW_MS } from "./limits.ts";

/** Delete the slots that left the window, and the IP addresses they hold. */
export const purgeLimitSlots = Effect.gen(function* () {
	const db = yield* PgDrizzle;
	const now = yield* Clock.currentTimeMillis;
	yield* db
		.delete(limitSlotsTable)
		.where(lte(limitSlotsTable.takenAt, new Date(now - LIMIT_WINDOW_MS)));
});
