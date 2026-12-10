// The check-off history and recurring tasks of a quest, for its streaks
// (src/streaks/streaks.ts).
import { and, asc, eq, exists, gte, lt, sql } from "drizzle-orm";
import {
  checkOffInQuestOpenTo,
  listItemOpenTo,
  listOpenTo,
  questOpenTo,
} from "@/accounts/owner-scope.ts";
import { lockAccountForWrite } from "@/accounts/users-store.ts";
import { getDb, inTransaction } from "@/db/client.ts";
import { databaseInstant, databaseNow } from "@/db/database-clock.ts";
import { expireReads } from "@/db/read-cache.ts";
import { events } from "@/db/tables/events.ts";
import { listItems, lists } from "@/db/tables/lists.ts";
import { quests } from "@/db/tables/quests.ts";
import { users } from "@/db/tables/users.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import { recordCheckOff } from "@/experience/experience-store.ts";
import { parseQuestId, type QuestId, type UserId } from "@/ids.ts";
import { LIST_ID, type ListId } from "@/lists/list.ts";
import { LIST_ITEM_ID, type ListItemId } from "@/lists/list-item.ts";
import { checkedOffAt } from "@/lists/quest-today.ts";
import {
  keepQuestReadToday,
  keepQuestsReadToday,
} from "@/quests/quest-reads.ts";
import {
  addPeriods,
  HISTORY_DAYS,
  type LocalDate,
  localDate,
  periodOf,
  STREAK_TABLE_PERIODS,
  type TaskHistory,
  type TrackedTask,
} from "./streaks.ts";

// A recurring task with the list item and list that hold it, so it can be
// checked off where it is shown.
interface RecurringTask extends TrackedTask {
  readonly id: ListItemId;
  readonly listId: ListId;
}

// An Active quest's recurring tasks and its check-off history, for Home's
// table of streaks across quests.
interface StreakQuest {
  readonly quest: { readonly id: QuestId; readonly name: string };
  readonly history: TaskHistory;
  readonly tasks: readonly RecurringTask[];
}

// An instant as a Postgres timestamptz.
// The quest's check-off history at the instant now, in its owner's time
// zone, or undefined when the quest isn't open to user. It is read inside a
// cached read, which it keeps until the quest's next midnight.
async function readTaskHistory(
  user: UserId,
  questId: QuestId,
  now: Date,
): Promise<TaskHistory | undefined> {
  await keepQuestReadToday(user, questId);
  return await withAppErrors("readTaskHistory", async () => {
    const db = getDb();
    const [quest] = await db
      .select({
        timeZone: users.timeZone,
        today: sql<string>`(${databaseInstant(now)} at time zone ${users.timeZone})::date::text`,
      })
      .from(quests)
      .innerJoin(users, eq(users.id, quests.userId))
      .where(and(eq(quests.id, questId), questOpenTo(user)));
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
          checkOffInQuestOpenTo(user),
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

// The quest's check-off history now, by the database's clock, for the
// quest's page.
async function readTaskHistoryNow(
  user: UserId,
  questId: QuestId,
): Promise<TaskHistory | undefined> {
  "use cache";
  return await readTaskHistory(user, questId, await databaseNow());
}

// The quest's recurring tasks, in list order, across its task lists, each
// done or not at the instant now. It is read inside a cached read, which it
// keeps until the quest's next midnight.
async function readRecurringTasks(
  user: UserId,
  questId: QuestId,
  now: Date,
): Promise<RecurringTask[]> {
  await keepQuestReadToday(user, questId);
  return await withAppErrors("readRecurringTasks", async () => {
    const rows = await getDb()
      .select({
        id: listItems.id,
        listId: listItems.listId,
        number: listItems.taskNumber,
        text: listItems.text,
        cadence: listItems.cadence,
        done: checkedOffAt(now).mapWith(Boolean),
        createdAt: listItems.createdAt,
      })
      .from(listItems)
      .innerJoin(lists, eq(lists.id, listItems.listId))
      .where(
        and(
          eq(listItems.questId, questId),
          listItemOpenTo(user),
          listOpenTo(user),
          eq(listItems.recurring, true),
        ),
      )
      .orderBy(lists.position, listItems.position, listItems.id);
    return rows.flatMap(({ id, listId, number, ...task }) => {
      if (number === null) {
        return [];
      }
      return [
        {
          id: LIST_ITEM_ID.parse(id),
          listId: LIST_ID.parse(listId),
          number,
          ...task,
        },
      ];
    });
  });
}

// Every Active quest open to the user that has a recurring task, oldest
// first, with its recurring tasks and check-off history now, by the
// database's clock.
async function readStreakQuests(
  user: UserId,
  at?: Date,
): Promise<readonly StreakQuest[]> {
  "use cache";
  await keepQuestsReadToday(user);
  return await withAppErrors("readStreakQuests", async () => {
    const db = getDb();
    const rows = await db
      .select({ id: quests.id, name: quests.name })
      .from(quests)
      .where(
        and(
          questOpenTo(user),
          eq(quests.status, "active"),
          exists(
            db
              .select({ id: listItems.id })
              .from(listItems)
              .where(
                and(
                  eq(listItems.questId, quests.id),
                  eq(listItems.recurring, true),
                ),
              ),
          ),
        ),
      )
      .orderBy(asc(quests.createdAt), asc(quests.id));
    const now = at ?? (await databaseNow());
    const found = await Promise.all(
      rows.map(async ({ id, name }) => {
        const questId = parseQuestId(id);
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

// Whether someone checked off a recurring task in an earlier period, the
// day, week or month by its cadence that holds a date, as Home changes it:
// checking it off adds a check-off in that period, earning its experience,
// and unchecking it takes back every check-off in it. The current period is
// the task's own check, so it is not changed here. False when the quest
// isn't open to the user and Active, it has no such recurring task, or the
// period is outside the table's earlier periods, which include those before
// the task was added. The current period is the one that holds the instant now,
// and a check-off this adds is recorded then.
async function markTaskPeriod(
  user: UserId,
  questId: QuestId,
  change: {
    readonly localDate: LocalDate;
    readonly number: number;
    readonly done: boolean;
  },
  now: Date,
): Promise<boolean> {
  const marked = await withAppErrors("markTaskPeriod", () =>
    inTransaction(async (tx) => {
      if (!(await lockAccountForWrite(tx, user))) {
        return false;
      }
      // Account deletion cascades to the quest, then to its list items.
      const [quest] = await tx
        .select({ id: quests.id })
        .from(quests)
        .where(and(eq(quests.id, questId), questOpenTo(user)))
        .for("key share");
      if (quest === undefined) {
        return false;
      }
      const [task] = await tx
        .select({
          createdAt: listItems.createdAt,
          cadence: listItems.cadence,
          timeZone: users.timeZone,
          today: sql<string>`(${databaseInstant(now)} at time zone ${users.timeZone})::date::text`,
        })
        .from(listItems)
        .innerJoin(quests, eq(quests.id, listItems.questId))
        .innerJoin(users, eq(users.id, quests.userId))
        .where(
          and(
            eq(listItems.questId, questId),
            eq(listItems.taskNumber, change.number),
            eq(listItems.recurring, true),
            listItemOpenTo(user),
            questOpenTo(user),
            eq(quests.status, "active"),
          ),
        )
        .for("update", { of: listItems });
      if (task === undefined) {
        return false;
      }
      const { cadence, timeZone, today } = task;
      const period = periodOf(change.localDate, cadence);
      const added = localDate(task.createdAt, timeZone);
      if (
        period >= periodOf(today, cadence) ||
        period < addPeriods(today, cadence, 1 - STREAK_TABLE_PERIODS)
      ) {
        return false;
      }
      const ownerDate = sql`coalesce(${events.checkOffDay}, (${events.gainedAt} at time zone ${timeZone})::date)`;
      const inPeriod = and(
        eq(events.questId, questId),
        eq(events.event, "checking-off"),
        eq(events.source, String(change.number)),
        gte(ownerDate, sql`${period}::date`),
        lt(ownerDate, sql`${addPeriods(period, cadence, 1)}::date`),
      );
      if (!change.done) {
        await tx.delete(events).where(inPeriod);
        return true;
      }
      const [already] = await tx
        .select({ id: events.id })
        .from(events)
        .where(inPeriod)
        .limit(1);
      // The period's first date, or the date the task was added when that
      // falls inside the period, so the check-off counts after it.
      let date = period;
      if (periodOf(added, cadence) === period) {
        date = added;
      }
      if (already === undefined) {
        // Noon that day, well inside it in the owner's time zone.
        await recordCheckOff(
          tx,
          { user, questId },
          { source: String(change.number), cadence },
          {
            gainedAt: sql`(${date}::date + time '12:00') at time zone ${task.timeZone}`,
            recordedAt: now,
          },
        );
      }
      return true;
    }),
  );
  expireReads({ accounts: [user], quests: [questId] });
  return marked;
}

export type { RecurringTask, StreakQuest };
export {
  markTaskPeriod,
  readRecurringTasks,
  readStreakQuests,
  readTaskHistory,
  readTaskHistoryNow,
};
