// Each Active quest's check-off history and recurring tasks, for Home's table
// of streaks across quests. The check-off that writes them is in
// src/server/writes/streaks/streak-store.ts.

import { and, asc, eq, exists, gte, sql } from "drizzle-orm";
import { getDb } from "@/server/infrastructure/db/client.ts";
import {
  databaseInstant,
  databaseNow,
} from "@/server/infrastructure/db/database-clock.ts";
import {
  keepGrimoireReadToday,
  keepGrimoiresReadToday,
} from "@/server/infrastructure/db/grimoire-read-cache.ts";
import { checkedOffAt } from "@/server/infrastructure/db/grimoire-today.ts";
import {
  checkOffInGrimoireOpenTo,
  grimoireOpenTo,
  passageOpenTo,
  spellOpenTo,
} from "@/server/infrastructure/db/owner-scope.ts";
import { events } from "@/server/infrastructure/db/tables/events.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import {
  passages,
  spells,
} from "@/server/infrastructure/db/tables/passages.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import type { StreakGrimoire } from "@/shared/contracts/streaks/streak-grimoire.ts";
import {
  type GrimoireId,
  parseGrimoireId,
  type UserId,
} from "@/shared/domain/ids.ts";
import {
  HISTORY_DAYS,
  type TaskHistory,
  type TrackedTask,
} from "@/shared/domain/streaks/streaks.ts";

// The quest's check-off history at the instant now, in its owner's time
// zone, or undefined when the quest isn't open to user. It is read inside a
// cached read, which it keeps until the quest's next midnight.
async function readTaskHistory(
  user: UserId,
  questId: GrimoireId,
  now: Date,
): Promise<TaskHistory | undefined> {
  await keepGrimoireReadToday(user, questId);
  return await withAppErrors("readTaskHistory", async () => {
    const db = getDb();
    const [quest] = await db
      .select({
        timeZone: users.timeZone,
        today: sql<string>`(${databaseInstant(now)} at time zone ${users.timeZone})::date::text`,
      })
      .from(quests)
      .innerJoin(users, eq(users.id, quests.userId))
      .where(and(eq(quests.id, questId), grimoireOpenTo(user)));
    if (quest === undefined) {
      return;
    }
    const rows = await db
      .selectDistinct({
        source: events.source,
        date: sql<string>`coalesce(${events.checkOffDay}, (${events.gainedAt} at time zone ${quest.timeZone})::date)::text`,
      })
      .from(events)
      .where(
        and(
          eq(events.questId, questId),
          checkOffInGrimoireOpenTo(user),
          gte(
            events.gainedAt,
            sql`${databaseInstant(now)} - make_interval(days => ${HISTORY_DAYS + 1})`,
          ),
        ),
      );
    const dates = new Map<number, string[]>();
    for (const { source, date } of rows) {
      const number = Number(source);
      if (Number.isInteger(number)) {
        dates.set(number, [...(dates.get(number) ?? []), date]);
      }
    }
    return {
      today: quest.today,
      timeZone: quest.timeZone,
      checkOffs: [...dates].map(([number, each]) => ({
        number,
        dates: each.toSorted(),
      })),
    };
  });
}

// The quest's recurring tasks, in list order, across its task lists, each
// done or not at the instant now. It is read inside a cached read, which it
// keeps until the quest's next midnight.
async function readRecurringTasks(
  user: UserId,
  questId: GrimoireId,
  now: Date,
): Promise<TrackedTask[]> {
  await keepGrimoireReadToday(user, questId);
  return await withAppErrors("readRecurringTasks", async () => {
    const rows = await getDb()
      .select({
        number: spells.taskNumber,
        text: spells.text,
        cadence: spells.cadence,
        done: checkedOffAt(now).mapWith(Boolean),
        createdAt: spells.createdAt,
      })
      .from(spells)
      .innerJoin(passages, eq(passages.id, spells.listId))
      .where(
        and(
          eq(spells.questId, questId),
          spellOpenTo(user),
          passageOpenTo(user),
          eq(spells.recurring, true),
        ),
      )
      .orderBy(passages.position, spells.position, spells.id);
    return rows.flatMap(({ number, ...task }) => {
      if (number === null) {
        return [];
      }
      return [{ number, ...task }];
    });
  });
}

// Every Active quest open to the user that has a recurring task, oldest
// first, with its recurring tasks and check-off history now, by the
// database's clock.
async function readStreakGrimoires(
  user: UserId,
  at?: Date,
): Promise<readonly StreakGrimoire[]> {
  "use cache";
  await keepGrimoiresReadToday(user);
  return await withAppErrors("readStreakQuests", async () => {
    const db = getDb();
    const rows = await db
      .select({ id: quests.id, name: quests.name })
      .from(quests)
      .where(
        and(
          grimoireOpenTo(user),
          eq(quests.status, "active"),
          exists(
            db
              .select({ id: spells.id })
              .from(spells)
              .where(
                and(eq(spells.questId, quests.id), eq(spells.recurring, true)),
              ),
          ),
        ),
      )
      .orderBy(asc(quests.createdAt), asc(quests.id));
    const now = at ?? (await databaseNow());
    const found = await Promise.all(
      rows.map(async ({ id, name }) => {
        const questId = parseGrimoireId(id);
        if (questId === undefined) {
          return [];
        }
        const [history, tasks] = await Promise.all([
          readTaskHistory(user, questId, now),
          readRecurringTasks(user, questId, now),
        ]);
        if (history === undefined) {
          return [];
        }
        return [{ quest: { id: questId, name }, history, tasks }];
      }),
    );
    return found.flat();
  });
}

export { readRecurringTasks, readStreakGrimoires, readTaskHistory };
