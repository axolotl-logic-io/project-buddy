ALTER TABLE "performances" DROP CONSTRAINT "performances_quest_id_list_id_lists_quest_id_id_fk";
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "earned_quest_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "earned_source" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "check_off_day" date;--> statement-breakpoint
ALTER TABLE "list_items" ADD COLUMN "moved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_earned_quest_id_quests_id_fk" FOREIGN KEY ("earned_quest_id") REFERENCES "public"."quests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "performances" ADD CONSTRAINT "performances_quest_id_quests_id_fk" FOREIGN KEY ("quest_id") REFERENCES "public"."quests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "performances" ADD CONSTRAINT "performances_list_id_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."lists"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "list_items" ALTER CONSTRAINT "list_items_quest_id_list_id_lists_quest_id_id_fk" DEFERRABLE;
