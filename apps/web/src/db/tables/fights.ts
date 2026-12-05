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
    deadline: timestamp("deadline", { withTimezone: true }),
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

const fighters = pgTable(
  "fighters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fightId: uuid("fight_id")
      .notNull()
      .references(() => fightRecords.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull(),
    leftAt: timestamp("left_at", { withTimezone: true }),
    reason: text("reason", {
      enum: [
        "fled",
        "defeated",
        "slaying",
        "expired",
        "closed",
        "removed",
        "release",
      ],
    }),
    history: jsonb("history"),
  },
  (table) => [
    check(
      "fighters_valid_departure",
      sql`(${table.leftAt} is null and ${table.reason} is null) or
          (${table.leftAt} is not null and ${table.leftAt} >= ${table.joinedAt} and ${table.reason} is not null)`,
    ),
    check(
      "fighters_valid_reason",
      sql`${table.reason} in ('fled', 'defeated', 'slaying', 'expired', 'closed', 'removed', 'release')`,
    ),
    index("fighters_fight_idx").on(table.fightId),
    index("fighters_user_joined_idx").on(table.userId, table.joinedAt),
    uniqueIndex("fighters_one_active_idx")
      .on(table.userId)
      .where(sql`${table.leftAt} is null`),
  ],
);

export { fighters, fightRecords };
