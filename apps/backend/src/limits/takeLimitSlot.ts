import { and, count, eq, gt, sql } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { dieWithoutParams } from "../db/helpers/dieWithoutParams.ts";
import type { PgDrizzle } from "../db/PgDrizzle.ts";
import { limitSlotsTable } from "../db/schema/limit-slots.table.ts";
import { LimitReached } from "./LimitReached.error.ts";
import { LIMIT_WINDOW_MS, type LimitName, limits } from "./limits.ts";

type Transaction = Parameters<
	Parameters<PgDrizzle["Service"]["transaction"]>[0]
>[0];

/**
 * Take one slot under a limit and return its id, or fail with `LimitReached`.
 *
 * It needs a transaction: the lock that makes parallel requests for the same
 * subject count one after the other is held until that transaction ends. Callers
 * taking several slots must always take them in the same order, or they deadlock.
 */
export function takeLimitSlot(
	tx: Transaction,
	args: {
		limitName: LimitName;
		subject: string;
	},
) {
	return Effect.gen(function* () {
		const { limitName, subject } = args;

		// Make parallel requests for this subject wait their turn
		yield* tx.execute(
			sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${limitName}:${subject}`}, 0))`,
		);

		// Count the slots still inside the window
		const now = yield* Clock.currentTimeMillis;
		const counted = yield* tx
			.select({
				taken: count(),
			})
			.from(limitSlotsTable)
			.where(
				and(
					eq(limitSlotsTable.limitName, limitName),
					eq(limitSlotsTable.subject, subject),
					gt(limitSlotsTable.takenAt, new Date(now - LIMIT_WINDOW_MS)),
				),
			);
		if ((counted[0]?.taken ?? 0) >= limits[limitName]) {
			return yield* new LimitReached({
				limitName,
			});
		}

		// Take the slot
		const inserted = yield* tx
			.insert(limitSlotsTable)
			.values({
				limitName,
				subject,
				takenAt: new Date(now),
			})
			.returning({
				id: limitSlotsTable.id,
			});
		const slot = inserted[0];
		if (!slot) {
			return yield* Effect.die("Insert returned no slot row");
		}
		return slot.id;
	}).pipe(Effect.catchTag("EffectDrizzleQueryError", dieWithoutParams));
}
