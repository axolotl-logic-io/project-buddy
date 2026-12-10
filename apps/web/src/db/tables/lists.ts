import { type SQL, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  type PgColumn,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { quests } from "./quests.ts";

// Trim the same whitespace as the list name form, including nonbreaking spaces.
function listNameKey(name: PgColumn | string): SQL<string> {
  return sql<string>`lower(btrim(${name}, U&'\\0009\\000A\\000B\\000C\\000D\\0020\\00A0\\1680\\2000\\2001\\2002\\2003\\2004\\2005\\2006\\2007\\2008\\2009\\200A\\2028\\2029\\202F\\205F\\3000\\FEFF'))`;
}

const lists = pgTable(
  "lists",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    questId: uuid("quest_id")
      .notNull()
      .references(() => quests.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    name: text("name").notNull(),
    type: text("type").notNull(),
    version: integer("version").notNull().default(0),
    // The list's place among the quest's pinned lists, which its Overview
    // shows in full, for everyone in the quest; null while it isn't
    // pinned. Only the order matters, so the places may have gaps.
    pinnedPosition: integer("pinned_position"),
    pinnedRow: integer("pinned_row"),
  },
  (table) => [
    unique("lists_quest_id_id_key").on(table.questId, table.id),
    uniqueIndex("lists_quest_position_idx").on(table.questId, table.position),
    uniqueIndex("lists_quest_name_idx").on(
      table.questId,
      listNameKey(table.name),
    ),
    check(
      "lists_type_valid",
      sql`${table.type} in ('plain', 'task', 'quick-note', 'tally', 'date', 'zotero-collection', 'essay')`,
    ),
  ],
);

const listItems = pgTable(
  "list_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    questId: uuid("quest_id").notNull(),
    listId: uuid("list_id").notNull(),
    position: integer("position").notNull(),
    text: text("text").notNull(),
    taskNumber: integer("task_number"),
    checkedOff: boolean("checked_off").notNull().default(false),
    // The quest owner's calendar date when the task was checked off. A
    // recurring task counts as checked off only in the day, week or month
    // that holds that date, by its cadence.
    checkedOffOn: date("checked_off_on", { mode: "string" }),
    recurring: boolean("recurring").notNull().default(false),
    recurringSince: timestamp("recurring_since", { withTimezone: true }),
    // How often a recurring task repeats. A one-off task keeps the cadence
    // it last had, which it takes again if it is made recurring.
    cadence: text("cadence", { enum: ["daily", "weekly", "monthly"] })
      .notNull()
      .default("daily"),
    // A date's calendar day, in its quest owner's time zone, on a Dates
    // list's items alone.
    day: date("day", { mode: "string" }),
    movedAt: timestamp("moved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.questId, table.listId],
      foreignColumns: [lists.questId, lists.id],
    }).onDelete("cascade"),
    index("list_items_list_position_idx").on(table.listId, table.position),
    uniqueIndex("list_items_quest_task_number_idx").on(
      table.questId,
      table.taskNumber,
    ),
    check(
      "list_items_cadence_valid",
      sql`${table.cadence} in ('daily', 'weekly', 'monthly')`,
    ),
  ],
);

export { listItems, listNameKey, lists };
