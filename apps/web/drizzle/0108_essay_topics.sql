ALTER TABLE "essay_outline_nodes" DROP CONSTRAINT "essay_outline_content_valid";--> statement-breakpoint
UPDATE "essay_outline_nodes" SET "kind" = 'topic' WHERE "kind" = 'section';--> statement-breakpoint
ALTER TABLE "essay_outline_nodes" ADD CONSTRAINT "essay_outline_content_valid" CHECK (("essay_outline_nodes"."kind" = 'topic' and "essay_outline_nodes"."name" is not null
        and char_length("essay_outline_nodes"."name") between 1 and 80
        and "essay_outline_nodes"."name" = btrim("essay_outline_nodes"."name")
        and "essay_outline_nodes"."name" !~ U&'[\000A\000D\2028\2029]'
        and "essay_outline_nodes"."content" is null)
        or ("essay_outline_nodes"."kind" = 'paragraph' and "essay_outline_nodes"."name" is null
        and "essay_outline_nodes"."content" is not null and char_length("essay_outline_nodes"."content") between 1 and 10000));