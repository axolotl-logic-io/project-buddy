ALTER TABLE "essay_citations" ADD COLUMN "work_key" text;
--> statement-breakpoint
UPDATE "essay_citations" AS citation
SET "work_key" = collection."zotero_user_id" || ':' || reference."item_key"
FROM "zotero_references" AS reference
JOIN "zotero_lists" AS collection ON collection."list_id" = reference."list_id"
WHERE citation."reference_id" = reference."id";
