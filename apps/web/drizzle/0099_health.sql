-- Health: every account's health starts full now, and an event made before
-- this records when it was gained, so no earlier check-off reads as late.
ALTER TABLE "events" ADD COLUMN "recorded_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
UPDATE "events" SET "recorded_at" = "gained_at";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "health_since" timestamp with time zone DEFAULT now() NOT NULL;
