CREATE TABLE "essay_citations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"node_id" uuid NOT NULL,
	"reference_id" uuid,
	"reference_href" text,
	"work_key" text NOT NULL,
	"works_cited" jsonb NOT NULL,
	"default_text" text NOT NULL,
	"own_text" text
);
--> statement-breakpoint
CREATE TABLE "essay_word_changes" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "essay_word_changes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"essay_id" uuid NOT NULL,
	"node_id" uuid,
	"user_id" uuid,
	"at" timestamp with time zone NOT NULL,
	"words_before" integer NOT NULL,
	"words_after" integer NOT NULL,
	"kind" text NOT NULL,
	"ends_change" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "essay_outline_nodes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"essay_id" uuid NOT NULL,
	"parent_id" uuid,
	"position" integer NOT NULL,
	"kind" text NOT NULL,
	"name" text,
	"content" text,
	"version" integer DEFAULT 0 NOT NULL,
	"saved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removal" uuid,
	CONSTRAINT "essay_outline_nodes_essay_id_id_key" UNIQUE("essay_id","id"),
	CONSTRAINT "essay_outline_position_valid" CHECK ("essay_outline_nodes"."position" >= 0),
	CONSTRAINT "essay_outline_content_valid" CHECK (("essay_outline_nodes"."kind" = 'section' and "essay_outline_nodes"."name" is not null
        and char_length("essay_outline_nodes"."name") between 1 and 80
        and "essay_outline_nodes"."name" = btrim("essay_outline_nodes"."name")
        and "essay_outline_nodes"."name" !~ U&'[\000A\000D\2028\2029]'
        and "essay_outline_nodes"."content" is null)
        or ("essay_outline_nodes"."kind" = 'paragraph' and "essay_outline_nodes"."name" is null
        and "essay_outline_nodes"."content" is not null and char_length("essay_outline_nodes"."content") between 1 and 10000))
);
--> statement-breakpoint
ALTER TABLE "lists" DROP CONSTRAINT "lists_type_valid";--> statement-breakpoint
ALTER TABLE "zotero_references" ADD COLUMN "default_citation_text" text;--> statement-breakpoint
ALTER TABLE "essay_citations" ADD CONSTRAINT "essay_citations_node_id_essay_outline_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."essay_outline_nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_citations" ADD CONSTRAINT "essay_citations_reference_id_zotero_references_id_fk" FOREIGN KEY ("reference_id") REFERENCES "public"."zotero_references"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_word_changes" ADD CONSTRAINT "essay_word_changes_essay_id_lists_id_fk" FOREIGN KEY ("essay_id") REFERENCES "public"."lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_word_changes" ADD CONSTRAINT "essay_word_changes_node_id_essay_outline_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."essay_outline_nodes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_word_changes" ADD CONSTRAINT "essay_word_changes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_outline_nodes" ADD CONSTRAINT "essay_outline_nodes_essay_id_lists_id_fk" FOREIGN KEY ("essay_id") REFERENCES "public"."lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_outline_nodes" ADD CONSTRAINT "essay_outline_nodes_saved_by_users_id_fk" FOREIGN KEY ("saved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "essay_outline_nodes" ADD CONSTRAINT "essay_outline_parent_fk" FOREIGN KEY ("essay_id","parent_id") REFERENCES "public"."essay_outline_nodes"("essay_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "essay_citations_node_idx" ON "essay_citations" USING btree ("node_id");--> statement-breakpoint
CREATE INDEX "essay_word_changes_essay_at_idx" ON "essay_word_changes" USING btree ("essay_id","at");--> statement-breakpoint
CREATE INDEX "essay_word_changes_user_at_idx" ON "essay_word_changes" USING btree ("user_id","at");--> statement-breakpoint
CREATE INDEX "essay_outline_siblings_idx" ON "essay_outline_nodes" USING btree ("essay_id","parent_id","position");--> statement-breakpoint
ALTER TABLE "lists" ADD CONSTRAINT "lists_type_valid" CHECK ("lists"."type" in ('plain', 'task', 'quick-note', 'tally', 'date', 'zotero-collection', 'essay'));