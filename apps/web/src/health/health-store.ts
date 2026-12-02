// Reads what a user's health and Activity Log are worked out from
// (src/health/health.ts): their own events since their health began, and
// the recurring tasks of the Active quests open to them with the moments
// anyone checked those off. Health has no table of its own: it follows
// from the events and tasks it reads, so the writes that change those
// expire it.
import { and, asc, eq, gte, inArray, or, sql } from "drizzle-orm";
import {
  checkOffInQuestOpenTo,
  eventOwnedBy,
  listItemOpenTo,
  listOpenTo,
  questOpenTo,
} from "@/accounts/owner-scope.ts";
import { type Database, getDb } from "@/db/client.ts";
import { databaseNow } from "@/db/database-clock.ts";
import { events } from "@/db/tables/events.ts";
import { listItems, lists } from "@/db/tables/lists.ts";
import { questMembers } from "@/db/tables/quest-members.ts";
import { quests } from "@/db/tables/quests.ts";
import { users } from "@/db/tables/users.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import { EVENT_KIND } from "@/experience/experience.ts";
import { readExperience } from "@/experience/experience-store.ts";
import {
  type Activity,
  activityOf,
  type QuestRef,
  type RecordedEvent,
  type WatchedTask,
} from "@/health/health.ts";
import { parseQuestId, type QuestId, type UserId } from "@/ids.ts";
import { checkedOffAt } from "@/lists/quest-today.ts";
import { keepQuestsReadToday } from "@/quests/quest-reads.ts";
import { CADENCES, type Cadence } from "@/streaks/streaks.ts";

// The longest period, a month, can start this many days before it ends, so
// check-offs this long before a user's health began can still save a
// period that ends after it.
const LONGEST_PERIOD_DAYS = 31;

interface OpenQuest extends QuestRef {
  readonly timeZone: string;
}

interface Item {
  readonly text: string;
  readonly list: string;
  readonly cadence: Cadence | undefined;
}

function cadenceOf(value: string): Cadence {
  return CADENCES.find((each) => each === value) ?? "daily";
}

// Every quest open to the user, by id, with its owner's time zone.
async function openQuests(
  db: Database,
  user: UserId,
): Promise<ReadonlyMap<QuestId, OpenQuest>> {
  const rows = await db
    .select({ id: quests.id, name: quests.name, timeZone: users.timeZone })
    .from(quests)
    .innerJoin(users, eq(users.id, quests.userId))
    .where(questOpenTo(user));
  return new Map(
    rows.flatMap(({ id, name, timeZone }) => {
      const questId = parseQuestId(id);
      if (questId === undefined) {
        return [];
      }
      return [[questId, { id: questId, name, timeZone }]];
    }),
  );
}

// The list items the user's events name, while their quests are open to
// them: a check-off's task by its quest and number, an addition's item by
// its id.
async function namedItems(
  db: Database,
  user: UserId,
  rows: readonly { readonly questId: string | null; readonly source: string }[],
): Promise<ReadonlyMap<string, Item>> {
  const keys = rows.flatMap(({ questId, source }) => {
    if (questId === null) {
      return [];
    }
    return [`${questId} ${source}`, source];
  });
  if (keys.length === 0) {
    return new Map();
  }
  const found = await db
    .select({
      id: listItems.id,
      questId: listItems.questId,
      number: listItems.taskNumber,
      text: listItems.text,
      recurring: listItems.recurring,
      cadence: listItems.cadence,
      list: lists.name,
    })
    .from(listItems)
    .innerJoin(lists, eq(lists.id, listItems.listId))
    .where(
      and(
        listItemOpenTo(user),
        listOpenTo(user),
        or(
          inArray(sql`${listItems.id}::text`, keys),
          inArray(
            sql`${listItems.questId}::text || ' ' || ${listItems.taskNumber}::text`,
            keys,
          ),
        ),
      ),
    );
  const named = new Map<string, Item>();
  for (const { id, questId, number, text, recurring, cadence, list } of found) {
    named.set(id, { text, list, cadence: undefined });
    if (number !== null) {
      let taskCadence: Cadence | undefined;
      if (recurring) {
        taskCadence = cadenceOf(cadence);
      }
      named.set(`${questId} ${number}`, { text, list, cadence: taskCadence });
    }
  }
  return named;
}

// The user's events since their health began, with what they name.
async function recordedEvents(
  db: Database,
  user: UserId,
  { since, timeZone }: { readonly since: Date; readonly timeZone: string },
  open: ReadonlyMap<QuestId, OpenQuest>,
): Promise<readonly RecordedEvent[]> {
  const rows = await db
    .select({
      id: events.id,
      event: events.event,
      questId: events.questId,
      source: events.source,
      gainedAt: events.gainedAt,
      recordedAt: events.recordedAt,
    })
    .from(events)
    .where(and(eventOwnedBy(user), gte(events.recordedAt, since)));
  const items = await namedItems(
    db,
    user,
    rows.filter(({ event }) => event === "adding" || event === "checking-off"),
  );
  return rows.flatMap((row) => {
    const event = EVENT_KIND.safeParse(row.event).data;
    if (event === undefined) {
      return [];
    }
    const questId = parseQuestId(row.questId ?? "");
    let quest: OpenQuest | undefined;
    if (questId !== undefined) {
      quest = open.get(questId);
    }
    let item: Item | undefined;
    if (event === "checking-off") {
      item = items.get(`${row.questId} ${row.source}`);
    } else if (event === "adding") {
      item = items.get(row.source);
    }
    let named: QuestRef | undefined;
    if (quest !== undefined) {
      named = { id: quest.id, name: quest.name };
    }
    return [
      {
        id: row.id,
        event,
        gainedAt: row.gainedAt,
        recordedAt: row.recordedAt,
        timeZone: quest?.timeZone ?? timeZone,
        quest: named,
        subject: item?.text,
        list: item?.list,
        cadence: item?.cadence,
      },
    ];
  });
}

// The recurring tasks of the Active quests open to the user, in Home's
// order, with the moments anyone checked each off, and each done or not at
// the instant now.
async function watchedTasks(
  db: Database,
  user: UserId,
  { since, now }: { readonly since: Date; readonly now: Date },
): Promise<readonly WatchedTask[]> {
  const rows = await db
    .select({
      questId: quests.id,
      questName: quests.name,
      timeZone: users.timeZone,
      joinedAt: questMembers.joinedAt,
      number: listItems.taskNumber,
      text: listItems.text,
      cadence: listItems.cadence,
      createdAt: listItems.createdAt,
      done: checkedOffAt(now).mapWith(Boolean),
    })
    .from(listItems)
    .innerJoin(lists, eq(lists.id, listItems.listId))
    .innerJoin(quests, eq(quests.id, listItems.questId))
    .innerJoin(users, eq(users.id, quests.userId))
    .leftJoin(
      questMembers,
      and(eq(questMembers.questId, quests.id), eq(questMembers.userId, user)),
    )
    .where(
      and(
        questOpenTo(user),
        listItemOpenTo(user),
        eq(quests.status, "active"),
        eq(listItems.recurring, true),
      ),
    )
    .orderBy(
      asc(quests.createdAt),
      asc(quests.id),
      asc(lists.position),
      asc(listItems.position),
      asc(listItems.id),
    );
  const questIds = [...new Set(rows.map(({ questId }) => questId))];
  if (questIds.length === 0) {
    return [];
  }
  const checkOffs = await db
    .select({
      questId: events.questId,
      source: events.source,
      gainedAt: events.gainedAt,
    })
    .from(events)
    .where(
      and(
        checkOffInQuestOpenTo(user),
        inArray(events.questId, questIds),
        gte(
          events.gainedAt,
          sql`${since.toISOString()}::timestamptz - make_interval(days => ${LONGEST_PERIOD_DAYS})`,
        ),
      ),
    );
  const moments = new Map<string, Date[]>();
  for (const { questId, source, gainedAt } of checkOffs) {
    const key = `${questId} ${source}`;
    moments.set(key, [...(moments.get(key) ?? []), gainedAt]);
  }
  return rows.flatMap((row) => {
    const questId = parseQuestId(row.questId);
    if (questId === undefined || row.number === null) {
      return [];
    }
    let watchedFrom = since;
    if (row.joinedAt !== null && row.joinedAt > since) {
      watchedFrom = row.joinedAt;
    }
    return [
      {
        quest: { id: questId, name: row.questName },
        text: row.text,
        cadence: cadenceOf(row.cadence),
        createdAt: row.createdAt,
        timeZone: row.timeZone,
        watchedFrom,
        done: row.done,
        checkOffs: moments.get(`${row.questId} ${row.number}`) ?? [],
      },
    ];
  });
}

// The user's health and Activity Log at the instant now. It is read inside
// a cached read, which it keeps until the next midnight of the quests open
// to them, which their own Life's is among. Any write to those quests or to
// the user's events expires it.
async function readActivity(user: UserId, now: Date): Promise<Activity> {
  await keepQuestsReadToday(user);
  const experience = await readExperience(user);
  return await withAppErrors("readActivity", async () => {
    const db = getDb();
    const [me] = await db
      .select({ since: users.healthSince, timeZone: users.timeZone })
      .from(users)
      .where(eq(users.id, user));
    const since = me?.since ?? now;
    const timeZone = me?.timeZone ?? "UTC";
    const open = await openQuests(db, user);
    const [recorded, tasks] = await Promise.all([
      recordedEvents(db, user, { since, timeZone }, open),
      watchedTasks(db, user, { since, now }),
    ]);
    return activityOf({
      now,
      since,
      timeZone,
      experience: experience.experience,
      events: recorded,
      tasks,
    });
  });
}

// The user's health and Activity Log now, by the database's clock, for Home
// and the Activity Log.
async function readActivityNow(user: UserId): Promise<Activity> {
  "use cache";
  return await readActivity(user, await databaseNow());
}

export { readActivity, readActivityNow };
