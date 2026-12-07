import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { listItems } from "./lists.ts";
import { users } from "./users.ts";

const listItemNotes = pgTable(
  "list_item_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    listItemId: uuid("list_item_id")
      .notNull()
      .references(() => listItems.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, {
      onDelete: "set null",
    }),
    text: text("text").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    revision: integer("revision").notNull().default(0),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedBy: uuid("removed_by").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("list_item_notes_item_idx").on(
      table.listItemId,
      table.createdAt,
      table.id,
    ),
    index("list_item_notes_removed_idx")
      .on(table.removedAt)
      .where(sql`${table.removedAt} is not null`),
  ],
);

export { listItemNotes };
