import { sql } from "drizzle-orm";
import {
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { quests } from "./quests.ts";
import { users } from "./users.ts";

const fightRecords = pgTable(
  "fights",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    startedBy: uuid("started_by").references(() => users.id, {
      onDelete: "set null",
    }),
    questId: uuid("quest_id").references(() => quests.id, {
      onDelete: "cascade",
    }),
    monster: text("monster").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    fledAt: timestamp("fled_at", { withTimezone: true }),
    fledBy: uuid("fled_by").references(() => users.id, {
      onDelete: "set null",
    }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closedBy: uuid("closed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    settled: jsonb("settled"),
  },
  (table) => [
    check(
      "fights_one_scope",
      sql`(${table.userId} is null) <> (${table.questId} is null)`,
    ),
    index("fights_user_started_idx").on(table.userId, table.startedAt),
    index("fights_quest_started_idx").on(table.questId, table.startedAt),
    uniqueIndex("fights_one_unsettled_home_idx")
      .on(table.userId)
      .where(sql`${table.settled} is null and ${table.questId} is null`),
    uniqueIndex("fights_one_unsettled_quest_idx")
      .on(table.questId)
      .where(sql`${table.settled} is null and ${table.questId} is not null`),
  ],
);

export { fightRecords };
