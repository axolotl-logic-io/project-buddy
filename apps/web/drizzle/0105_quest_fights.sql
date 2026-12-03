CREATE TABLE "fights" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"started_by" uuid,
	"quest_id" uuid,
	"monster" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"fled_at" timestamp with time zone,
	"fled_by" uuid,
	"closed_at" timestamp with time zone,
	"closed_by" uuid,
	"settled" jsonb,
	CONSTRAINT "fights_one_scope" CHECK (("fights"."user_id" is null) <> ("fights"."quest_id" is null))
);
--> statement-breakpoint
INSERT INTO "fights" ("id", "user_id", "started_by", "monster", "started_at", "fled_at", "fled_by", "settled")
SELECT "id", "user_id", "user_id", "monster", "started_at", "fled_at",
       CASE WHEN "fled_at" IS NOT NULL THEN "user_id" END,
       CASE WHEN "settled" IS NOT NULL THEN jsonb_build_object(
         'outcome', "settled"->'outcome',
         'participants', jsonb_build_object("user_id", "settled" || jsonb_build_object(
           'joinedAt', to_char("started_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
         ))
       ) END
FROM "home_fights";
--> statement-breakpoint
DROP TABLE "home_fights";--> statement-breakpoint
ALTER TABLE "fights" ADD CONSTRAINT "fights_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fights" ADD CONSTRAINT "fights_started_by_users_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fights" ADD CONSTRAINT "fights_quest_id_quests_id_fk" FOREIGN KEY ("quest_id") REFERENCES "public"."quests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fights" ADD CONSTRAINT "fights_fled_by_users_id_fk" FOREIGN KEY ("fled_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fights" ADD CONSTRAINT "fights_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fights_user_started_idx" ON "fights" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE INDEX "fights_quest_started_idx" ON "fights" USING btree ("quest_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fights_one_unsettled_home_idx" ON "fights" USING btree ("user_id") WHERE "fights"."settled" is null and "fights"."quest_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "fights_one_unsettled_quest_idx" ON "fights" USING btree ("quest_id") WHERE "fights"."settled" is null and "fights"."quest_id" is not null;
