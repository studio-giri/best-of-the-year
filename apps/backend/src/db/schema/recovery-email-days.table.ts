import { date, integer, snakeCase, timestamp } from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/** How many recovery emails were sent each UTC day (ADR-004). Holds no personal data. */
export const recoveryEmailDaysTable = pgTable("recovery_email_days", {
	day: date({
		mode: "string",
	}).primaryKey(),

	sent: integer().notNull(),

	// When the operator was alerted about this day; null means not alerted.
	alertedAt: timestamp({
		mode: "date",
		precision: 3,
	}),
});
