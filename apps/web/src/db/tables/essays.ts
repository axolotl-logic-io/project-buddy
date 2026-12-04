import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { lists } from "./lists.ts";
import { users } from "./users.ts";
import { zoteroReferences } from "./zotero.ts";

const outlineNodes = pgTable(
  "essay_outline_nodes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    essayId: uuid("essay_id")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id"),
    position: integer("position").notNull(),
    kind: text("kind", { enum: ["section", "paragraph"] }).notNull(),
    name: text("name"),
    content: text("content"),
    version: integer("version").notNull().default(0),
    savedBy: uuid("saved_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Only the removed node is marked. Its descendants keep their own state.
    removal: uuid("removal"),
  },
  (table) => [
    unique("essay_outline_nodes_essay_id_id_key").on(table.essayId, table.id),
    foreignKey({
      name: "essay_outline_parent_fk",
      columns: [table.essayId, table.parentId],
      foreignColumns: [table.essayId, table.id],
    }).onDelete("cascade"),
    index("essay_outline_siblings_idx").on(
      table.essayId,
      table.parentId,
      table.position,
    ),
    check("essay_outline_position_valid", sql`${table.position} >= 0`),
    check(
      "essay_outline_content_valid",
      sql`(${table.kind} = 'section' and ${table.name} is not null
        and char_length(${table.name}) between 1 and 80
        and ${table.name} = btrim(${table.name})
        and ${table.name} !~ U&'[\\000A\\000D\\2028\\2029]'
        and ${table.content} is null)
        or (${table.kind} = 'paragraph' and ${table.name} is null
        and ${table.content} is not null and char_length(${table.content}) between 1 and 10000)`,
    ),
  ],
);

// Place citations in content with U+FFFC followed by the citation UUID
// and a closing U+FFFC. The snapshot survives loss of the reference.
const essayCitations = pgTable(
  "essay_citations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nodeId: uuid("node_id")
      .notNull()
      .references(() => outlineNodes.id, { onDelete: "cascade" }),
    referenceId: uuid("reference_id").references(() => zoteroReferences.id, {
      onDelete: "set null",
    }),
    referenceHref: text("reference_href"),
    workKey: text("work_key").notNull(),
    worksCited: jsonb("works_cited").notNull(),
    defaultText: text("default_text").notNull(),
    ownText: text("own_text"),
  },
  (table) => [index("essay_citations_node_idx").on(table.nodeId)],
);

// One row per affected paragraph, including cuts and restored paragraphs.
// Only prose saves have kind save; structural changes still count toward totals.
const essayWordChanges = pgTable(
  "essay_word_changes",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    essayId: uuid("essay_id")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    nodeId: uuid("node_id").references(() => outlineNodes.id, {
      onDelete: "set null",
    }),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    at: timestamp("at", { withTimezone: true }).notNull(),
    wordsBefore: integer("words_before").notNull(),
    wordsAfter: integer("words_after").notNull(),
    kind: text("kind", { enum: ["save", "remove", "restore"] }).notNull(),
    endsChange: boolean("ends_change").notNull(),
  },
  (table) => [
    index("essay_word_changes_essay_at_idx").on(table.essayId, table.at),
    index("essay_word_changes_user_at_idx").on(table.userId, table.at),
  ],
);

export { essayCitations, essayWordChanges, outlineNodes };
