import { and, eq, isNull, sql } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { PgDrizzle } from "../../db/PgDrizzle.ts";
import { recoveryEmailDaysTable } from "../../db/schema/recovery-email-days.table.ts";
import { Env } from "../../env.ts";
import { Mailer } from "../../mailer/Mailer.ts";

/**
 * Count a sent recovery email in the day's total, and alert the operator once when
 * that total passes the threshold (ADR-004). It never fails: the person's email is
 * already gone, so a problem here is only logged.
 */
export const countRecoveryEmail = Effect.gen(function* () {
	const db = yield* PgDrizzle;
	const { recoveryAlertThreshold } = yield* Env;
	const now = new Date(yield* Clock.currentTimeMillis);
	const day = now.toISOString().slice(0, 10);

	// Add this email to the day's total
	const counted = yield* db
		.insert(recoveryEmailDaysTable)
		.values({
			day,
			sent: 1,
		})
		.onConflictDoUpdate({
			target: recoveryEmailDaysTable.day,
			set: {
				sent: sql`${recoveryEmailDaysTable.sent} + 1`,
			},
		})
		.returning({
			sent: recoveryEmailDaysTable.sent,
		});
	if ((counted[0]?.sent ?? 0) <= recoveryAlertThreshold) {
		return;
	}

	// Mark the day as alerted before sending: only one parallel request gets the row
	const marked = yield* db
		.update(recoveryEmailDaysTable)
		.set({
			alertedAt: now,
		})
		.where(
			and(
				eq(recoveryEmailDaysTable.day, day),
				isNull(recoveryEmailDaysTable.alertedAt),
			),
		)
		.returning({
			day: recoveryEmailDaysTable.day,
		});
	if (marked.length === 0) {
		return;
	}

	// Send the alert, or unmark the day so that the next recovery email retries it
	const mailer = yield* Mailer;
	yield* mailer
		.sendRecoveryVolumeAlert({
			day,
			threshold: recoveryAlertThreshold,
		})
		.pipe(
			Effect.onError(() =>
				db
					.update(recoveryEmailDaysTable)
					.set({
						alertedAt: null,
					})
					.where(eq(recoveryEmailDaysTable.day, day))
					.pipe(Effect.orDie),
			),
		);
}).pipe(
	Effect.catchCause((cause) =>
		Effect.logError("Could not track the volume of recovery emails", cause),
	),
);
