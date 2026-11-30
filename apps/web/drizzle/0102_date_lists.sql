-- Dates lists: a new list type whose items each have a calendar day, kept
-- in list_items.day. Additive: the live build never reads the new column,
-- and makes no list of the new type.
ALTER TABLE "lists" DROP CONSTRAINT "lists_type_valid";--> statement-breakpoint
ALTER TABLE "list_items" ADD COLUMN "day" date;--> statement-breakpoint
ALTER TABLE "lists" ADD CONSTRAINT "lists_type_valid" CHECK ("lists"."type" in ('plain', 'task', 'quick-note', 'tally', 'date', 'zotero-collection'));