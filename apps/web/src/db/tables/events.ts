import {
  date,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
// Relative imports: drizzle-kit loads this file without the @/ alias.
import { quests } from "./quests.ts";
import { users } from "./users.ts";

// Each row records an event for its acting user. Removing a quest keeps
// the experience it earned. Unchecking a task or restoring a quest takes
// back the newest event for its source. gained_at is when the event counts:
// for a check-off, a moment in the period it checks the task off for.
// recorded_at is when the user did it, later than gained_at for a
// check-off made from Home's recurring task grids for an earlier period
// (src/health/health.ts).
export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    event: text("event").notNull(),
    questId: uuid("quest_id").references(() => quests.id, {
      onDelete: "set null",
    }),
    source: text("source").notNull(),
    // A moved check-off still counts where it was earned for fight replay.
    earnedQuestId: uuid("earned_quest_id").references(() => quests.id, {
      onDelete: "set null",
    }),
    earnedSource: text("earned_source"),
    checkOffDay: date("check_off_day", { mode: "string" }),
    checkOffCadence: text("check_off_cadence", {
      enum: ["daily", "weekly", "monthly"],
    }),
    gainedAt: timestamp("gained_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    recordedAt: timestamp("recorded_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("events_user_id_event_idx").on(table.userId, table.event),
    index("events_quest_id_event_source_idx").on(
      table.questId,
      table.event,
      table.source,
    ),
  ],
);

// Recipients other than the check-off's author. Membership at check-off
// time determines who heals, and unchecking deletes the healing with its event.
export const sharedHealing = pgTable(
  "shared_healing",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("shared_healing_user_event_idx").on(
      table.userId,
      table.eventId,
    ),
    index("shared_healing_event_id_idx").on(table.eventId),
  ],
);
