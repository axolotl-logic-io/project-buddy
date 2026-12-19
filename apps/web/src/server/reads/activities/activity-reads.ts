import { and, asc, eq, inArray, or } from "drizzle-orm";
import { getDb } from "@/server/infrastructure/db/client.ts";
import {
  keepGrimoiresRead,
  keepGrimoiresReadToday,
} from "@/server/infrastructure/db/grimoire-read-cache.ts";
import { CHECKED_OFF_NOW } from "@/server/infrastructure/db/grimoire-today.ts";
import { keepRead } from "@/server/infrastructure/db/read-cache.ts";
import {
  activities,
  activityPassages,
  activityTasks,
} from "@/server/infrastructure/db/tables/activities.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import {
  passages,
  spells,
} from "@/server/infrastructure/db/tables/passages.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import { activeTaskPassage } from "@/server/reads/activities/activity-links.ts";
import {
  ACTIVITY,
  type Activity,
  type ActivityChoice,
  activityMatchesDay,
  type TodayActivity,
} from "@/shared/contracts/activities.ts";
import { systemNow } from "@/shared/domain/clock.ts";
import { GRIMOIRE_ID, type UserId } from "@/shared/domain/ids.ts";

const SECOND_MS = 1000;
const MIDNIGHT_SEARCH_MS = 108_000_000;

function activityDay(timeZone: string): {
  readonly today: string;
  readonly seconds: number;
} {
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const now = systemNow().getTime();
  const today = formatter.format(now);
  let low = now;
  let high = now + MIDNIGHT_SEARCH_MS;
  while (high - low > SECOND_MS) {
    const middle = Math.floor((low + high) / 2);
    if (formatter.format(middle) === today) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return { today, seconds: Math.max(1, Math.ceil((high - now) / SECOND_MS)) };
}

async function readActivitySchedule(
  user: UserId,
  timeZone: string,
): Promise<{
  readonly today: string;
  readonly activities: readonly Activity[];
}> {
  "use cache";
  const { today, seconds } = activityDay(timeZone);
  keepRead(user, [], seconds);
  return await withAppErrors("readActivitySchedule", async () => {
    const db = getDb();
    const rows = await db
      .select()
      .from(activities)
      .where(eq(activities.userId, user))
      .orderBy(asc(activities.createdAt), asc(activities.id));
    if (rows.length === 0) {
      return { today, activities: [] };
    }
    const ids = rows.map(({ id }) => id);
    const [passageLinks, taskLinks] = await Promise.all([
      db
        .select({
          activityId: activityPassages.activityId,
          id: activityPassages.passageId,
        })
        .from(activityPassages)
        .innerJoin(passages, eq(passages.id, activityPassages.passageId))
        .innerJoin(quests, eq(quests.id, passages.questId))
        .where(
          and(
            inArray(activityPassages.activityId, ids),
            activeTaskPassage(user),
          ),
        ),
      db
        .select({
          activityId: activityTasks.activityId,
          id: activityTasks.taskId,
        })
        .from(activityTasks)
        .innerJoin(spells, eq(spells.id, activityTasks.taskId))
        .innerJoin(passages, eq(passages.id, spells.listId))
        .innerJoin(quests, eq(quests.id, passages.questId))
        .where(
          and(inArray(activityTasks.activityId, ids), activeTaskPassage(user)),
        ),
    ]);
    await keepGrimoiresRead(user);
    return {
      today,
      activities: rows.map((row) =>
        ACTIVITY.parse({
          ...row,
          passageIds: passageLinks
            .filter((link) => link.activityId === row.id)
            .map((link) => link.id),
          taskIds: taskLinks
            .filter((link) => link.activityId === row.id)
            .map((link) => link.id),
        }),
      ),
    };
  });
}

async function readActivityChoices(
  user: UserId,
): Promise<readonly ActivityChoice[]> {
  "use cache";
  keepRead(user, []);
  return await withAppErrors("readActivityChoices", async () => {
    const rows = await getDb()
      .select({
        passageId: passages.id,
        passage: passages.name,
        quest: quests.name,
        taskId: spells.id,
        text: spells.text,
      })
      .from(passages)
      .innerJoin(quests, eq(quests.id, passages.questId))
      .leftJoin(
        spells,
        and(eq(spells.listId, passages.id), eq(spells.questId, quests.id)),
      )
      .where(activeTaskPassage(user))
      .orderBy(
        asc(quests.createdAt),
        asc(passages.position),
        asc(spells.position),
      );
    await keepGrimoiresRead(user);
    const byPassage = new Map<
      string,
      {
        id: string;
        name: string;
        grimoire: string;
        tasks: { id: string; text: string }[];
      }
    >();
    for (const row of rows) {
      let group = byPassage.get(row.passageId);
      if (group === undefined) {
        group = {
          id: row.passageId,
          name: row.passage,
          grimoire: row.quest,
          tasks: [],
        };
        byPassage.set(row.passageId, group);
      }
      if (row.taskId !== null) {
        group.tasks.push({ id: row.taskId, text: row.text ?? "" });
      }
    }
    return [...byPassage.values()].map(({ id, name, grimoire, tasks }) => ({
      id,
      name,
      grimoire,
      tasks,
    }));
  });
}

async function readActivityHeader(
  user: UserId,
  timeZone: string,
): Promise<{ readonly name: string; readonly color: 0 | 1 | 2 } | undefined> {
  const schedule = await readActivitySchedule(user, timeZone);
  const activity = schedule.activities.find((candidate) =>
    activityMatchesDay(candidate, schedule.today),
  );
  if (activity === undefined) {
    return undefined;
  }
  return { name: activity.name, color: activity.color };
}

async function readTodayActivities(
  user: UserId,
  timeZone: string,
): Promise<{
  readonly today: string;
  readonly activities: readonly TodayActivity[];
}> {
  "use cache";
  keepRead(user, [], activityDay(timeZone).seconds);
  const schedule = await readActivitySchedule(user, timeZone);
  const active = schedule.activities.filter((activity) =>
    activityMatchesDay(activity, schedule.today),
  );
  if (active.length === 0) {
    return { today: schedule.today, activities: [] };
  }

  const rows = await withAppErrors("readTodayActivities", () =>
    getDb()
      .select({
        id: spells.id,
        text: spells.text,
        listId: spells.listId,
        questId: spells.questId,
        passage: passages.name,
        grimoire: quests.name,
        checkedOff: CHECKED_OFF_NOW.mapWith(Boolean),
      })
      .from(spells)
      .innerJoin(passages, eq(passages.id, spells.listId))
      .innerJoin(quests, eq(quests.id, passages.questId))
      .where(
        and(
          activeTaskPassage(user),
          or(
            inArray(
              spells.listId,
              active.flatMap(({ passageIds }) => passageIds),
            ),
            inArray(
              spells.id,
              active.flatMap(({ taskIds }) => taskIds),
            ),
          ),
        ),
      )
      .orderBy(
        asc(quests.createdAt),
        asc(passages.position),
        asc(spells.position),
      ),
  );
  await keepGrimoiresReadToday(user);
  const seen = new Set<string>();
  const grouped = active.map((activity) => ({
    id: activity.id,
    name: activity.name,
    color: activity.color,
    tasks: rows
      .filter(
        (row) =>
          !seen.has(row.id) &&
          (activity.passageIds.includes(row.listId) ||
            activity.taskIds.includes(row.id)),
      )
      .map((row) => {
        seen.add(row.id);
        return { ...row, questId: GRIMOIRE_ID.parse(row.questId) };
      }),
  }));
  return { today: schedule.today, activities: grouped };
}

export {
  readActivityChoices,
  readActivityHeader,
  readActivitySchedule,
  readTodayActivities,
};
