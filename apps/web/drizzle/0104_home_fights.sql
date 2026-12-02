CREATE TABLE "home_fights" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"monster" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"fled_at" timestamp with time zone,
	"settled" jsonb
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "check_off_cadence" text;--> statement-breakpoint
ALTER TABLE "list_items" ADD COLUMN "recurring_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "home_fights" ADD CONSTRAINT "home_fights_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "home_fights_user_started_idx" ON "home_fights" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "home_fights_one_unsettled_idx" ON "home_fights" USING btree ("user_id") WHERE "home_fights"."settled" is null;
--> statement-breakpoint
UPDATE "users" SET "health_since" = now();
