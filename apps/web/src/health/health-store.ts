// Reads what a user's health and Activity Log are worked out from
// (src/health/health.ts): their own events since their health began, and
// the recurring tasks of the Active quests open to them with the moments
// anyone checked those off. Health has no table of its own: it follows
// from the events and tasks it reads, so the writes that change those
// expire it.
import { and, asc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import {
  checkOffInQuestOpenTo,
  eventOwnedBy,
  listItemOpenTo,
  listOpenTo,
  questOpenTo,
} from "@/accounts/owner-scope.ts";
import {
  type Database,
  getDb,
  inTransaction,
  type Transaction,
} from "@/db/client.ts";
import { databaseNow } from "@/db/database-clock.ts";
import { expireReads } from "@/db/read-cache.ts";
import { events } from "@/db/tables/events.ts";
import { homeFights } from "@/db/tables/home-fights.ts";
import { listItems, lists } from "@/db/tables/lists.ts";
import { questMembers } from "@/db/tables/quest-members.ts";
import { quests } from "@/db/tables/quests.ts";
import { users } from "@/db/tables/users.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import {
  EVENT_KIND,
  type Event,
  type EventCounts,
  NO_EVENTS,
} from "@/experience/experience.ts";
import {
  FIGHT_ID,
  type Fight,
  type FightId,
  SETTLED_FIGHT,
} from "@/fights/home-fight.ts";
import { type MonsterId, monsterById } from "@/fights/monsters.ts";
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
  for (const { id, questId, number, text, list } of found) {
    named.set(id, { text, list });
    if (number !== null) {
      named.set(`${questId} ${number}`, { text, list });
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
      cadence: events.checkOffCadence,
      questId: events.questId,
      source: events.source,
      gainedAt: events.gainedAt,
      recordedAt: events.recordedAt,
    })
    .from(events)
    .where(and(eventOwnedBy(user), gte(events.recordedAt, since)))
    .orderBy(asc(events.gainedAt), asc(events.id));
  const items = await namedItems(
    db,
    user,
    rows.filter(({ event }) => event === "adding" || event === "checking-off"),
  );
  return rows.flatMap((row) => {
    const event = EVENT_KIND.safeParse(row.event).data;
    if (event === undefined || event === "slaying") {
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
        taskKey: `${row.questId} ${row.source}`,
        gainedAt: row.gainedAt,
        recordedAt: row.recordedAt,
        timeZone: quest?.timeZone ?? timeZone,
        quest: named,
        subject: item?.text,
        list: item?.list,
        cadence: row.cadence ?? undefined,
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
      recurringSince: listItems.recurringSince,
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
    if (row.recurringSince !== null && row.recurringSince > watchedFrom) {
      watchedFrom = row.recurringSince;
    }
    return [
      {
        key: `${row.questId} ${row.number}`,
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

async function homeFightFacts(
  db: Database,
  user: UserId,
  since: Date,
  now: Date,
): Promise<readonly Fight[]> {
  const rows = await db
    .select()
    .from(homeFights)
    .where(
      and(
        eq(homeFights.userId, user),
        gte(homeFights.startedAt, since),
        lte(homeFights.startedAt, now),
      ),
    )
    .orderBy(asc(homeFights.startedAt), asc(homeFights.id));
  return rows.flatMap((row) => {
    const monster = monsterById(row.monster);
    const id = FIGHT_ID.safeParse(row.id).data;
    if (id === undefined || monster === undefined) {
      return [];
    }
    let settled: Fight["settled"];
    if (row.settled !== null) {
      settled = SETTLED_FIGHT.parse(row.settled);
    }
    let fledAt: Date | null = null;
    if (row.fledAt !== null && row.fledAt <= now) {
      ({ fledAt } = row);
    }
    return [{ id, monster, startedAt: row.startedAt, fledAt, settled }];
  });
}

// The persisted events. Slaying is replayed with the Home fight.
async function countRecordedEvents(
  db: Database,
  user: UserId,
): Promise<EventCounts> {
  const rows = await db
    .select({ event: events.event, counts: sql<number>`count(*)::int` })
    .from(events)
    .where(eventOwnedBy(user))
    .groupBy(events.event);
  const counts: Record<Event, number> = { ...NO_EVENTS };
  for (const row of rows) {
    const event = EVENT_KIND.safeParse(row.event).data;
    if (event !== undefined && event !== "slaying") {
      counts[event] = row.counts;
    }
  }
  return counts;
}

interface ReplayRead {
  readonly activity: Activity;
  readonly latest: Fight | undefined;
}

async function replayFrom(
  db: Database,
  user: UserId,
  now: Date,
): Promise<ReplayRead> {
  const [me] = await db
    .select({ since: users.healthSince, timeZone: users.timeZone })
    .from(users)
    .where(eq(users.id, user));
  const since = me?.since ?? now;
  const timeZone = me?.timeZone ?? "UTC";
  const open = await openQuests(db, user);
  const recorded = await recordedEvents(db, user, { since, timeZone }, open);
  const tasks = await watchedTasks(db, user, { since, now });
  const fights = await homeFightFacts(db, user, since, now);
  const counts = await countRecordedEvents(db, user);
  const activity = activityOf({
    now,
    since,
    timeZone,
    counts,
    events: recorded,
    tasks,
    fights,
  });
  return {
    activity,
    latest: fights.find((fight) => fight.settled === undefined),
  };
}

// Reads a consistent snapshot of health, experience and fights.
async function readActivity(user: UserId, now: Date): Promise<Activity> {
  return await withAppErrors("readActivity", () =>
    getDb().transaction(
      async (tx) => {
        const { activity } = await replayFrom(tx, user, now);
        return activity;
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    ),
  );
}

async function readActivityNow(user: UserId): Promise<Activity> {
  "use cache";
  await keepQuestsReadToday(user);
  return await readActivity(user, await databaseNow());
}

type HomeFightChange =
  | { readonly kind: "start"; readonly monster: MonsterId }
  | { readonly kind: "flee" | "undo-flee"; readonly fight: FightId };

async function changeWithin(
  tx: Transaction,
  user: UserId,
  change: HomeFightChange,
): Promise<boolean> {
  // Serialize fight changes and the acting user's task writes with the
  // same account row they lock before changing a quest.
  const [me] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, user))
    .for("update");
  if (me === undefined) {
    return false;
  }
  const now = await databaseNow(tx, sql`statement_timestamp()`);
  const { activity, latest } = await replayFrom(tx, user, now);
  if (change.kind === "start") {
    const monster = monsterById(change.monster);
    if (
      activity.fight !== undefined ||
      activity.recurringTasks === 0 ||
      activity.health === 0 ||
      monster === undefined ||
      monster.circle > activity.experience.circle
    ) {
      return false;
    }
    if (latest !== undefined && activity.result !== undefined) {
      // JSON timestamps are serialized as ISO strings at the storage boundary.
      await tx
        .update(homeFights)
        .set({ settled: activity.result })
        .where(and(eq(homeFights.userId, user), eq(homeFights.id, latest.id)));
    }
    await tx
      .insert(homeFights)
      .values({ userId: user, monster: monster.id, startedAt: now });
    return true;
  }
  if (latest?.id !== change.fight || latest.settled !== undefined) {
    return false;
  }
  let fledAt: Date | null = null;
  if (change.kind === "flee") {
    if (activity.fight === undefined) {
      return false;
    }
    fledAt = now;
  } else if (latest.fledAt === null) {
    return false;
  }
  await tx
    .update(homeFights)
    .set({ fledAt })
    .where(
      and(
        eq(homeFights.userId, user),
        eq(homeFights.id, latest.id),
        isNull(homeFights.settled),
      ),
    );
  return true;
}

async function changeHomeFight(
  user: UserId,
  change: HomeFightChange,
): Promise<boolean> {
  const saved = await withAppErrors("changeHomeFight", () =>
    inTransaction((tx) => changeWithin(tx, user, change)),
  );
  if (saved) {
    expireReads({ accounts: [user] });
  }
  return saved;
}

export { changeHomeFight, readActivity, readActivityNow };
