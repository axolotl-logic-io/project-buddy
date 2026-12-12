-- Quest days now start at midnight. Retire the Start Day records and
-- the old flag that identified the Dailies quest before Life.
DROP TABLE "quest_days";--> statement-breakpoint
DROP INDEX "quests_dailies_user_idx";--> statement-breakpoint
ALTER TABLE "quests" DROP COLUMN "dailies";
