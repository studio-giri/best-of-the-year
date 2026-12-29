import { sql } from "drizzle-orm";
import { index, snakeCase, text, timestamp, uuid } from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * One row per action counted toward a limit (ADR-004). `subject` is who the limit
 * applies to; it can be personal data, so rows are short-lived.
 */
export const limitSlotsTable = pgTable(
	"limit_slots",
	{
		id: uuid().primaryKey().default(sql`uuidv7()`),

		limitName: text().notNull(),

		subject: text().notNull(),

		takenAt: timestamp({
			mode: "date",
			precision: 3,
		}).notNull(),
	},
	(table) => [
		index().on(table.limitName, table.subject, table.takenAt),
	],
);
