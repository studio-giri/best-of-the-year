CREATE TABLE "limit_slots" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"limit_name" text NOT NULL,
	"subject" text NOT NULL,
	"taken_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recovery_email_days" (
	"day" date PRIMARY KEY,
	"sent" integer NOT NULL,
	"alerted_at" timestamp(3)
);
--> statement-breakpoint
CREATE INDEX "limit_slots_limit_name_subject_taken_at_index" ON "limit_slots" ("limit_name","subject","taken_at");