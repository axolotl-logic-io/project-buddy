import { sql } from "drizzle-orm";
import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./users.ts";

const homeFights = pgTable(
  "home_fights",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    monster: text("monster").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    fledAt: timestamp("fled_at", { withTimezone: true }),
    settled: jsonb("settled"),
  },
  (table) => [
    index("home_fights_user_started_idx").on(table.userId, table.startedAt),
    uniqueIndex("home_fights_one_unsettled_idx")
      .on(table.userId)
      .where(sql`${table.settled} is null`),
  ],
);

export { homeFights };
