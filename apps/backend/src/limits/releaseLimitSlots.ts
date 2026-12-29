import { inArray } from "drizzle-orm";
import { Effect } from "effect";
import { PgDrizzle } from "../db/PgDrizzle.ts";
import { limitSlotsTable } from "../db/schema/limit-slots.table.ts";

/** Give slots back when the action they were taken for did not happen. */
export function releaseLimitSlots(slotIds: ReadonlyArray<string>) {
	return Effect.gen(function* () {
		const db = yield* PgDrizzle;
		yield* db
			.delete(limitSlotsTable)
			.where(
				inArray(limitSlotsTable.id, [
					...slotIds,
				]),
			)
			.pipe(Effect.orDie);
	});
}
