-- Existing fights keep their original time limit: no deadline.
ALTER TABLE "fighters" DROP CONSTRAINT "fighters_valid_reason";--> statement-breakpoint
ALTER TABLE "fights" ADD COLUMN "deadline" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fighters" ADD CONSTRAINT "fighters_valid_reason" CHECK ("fighters"."reason" in ('fled', 'defeated', 'slaying', 'expired', 'closed', 'removed', 'release'));
