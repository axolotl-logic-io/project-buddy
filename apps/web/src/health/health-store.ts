// Reads the facts for health, experience, fights and the Activity Log.
// Shared fights can depend on a participant's health in other quests.
// Only the reader's own activity and the fights open to them leave this store.
import {
  and,
  asc,
  DrizzleQueryError,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import {
  checkOffInQuestOpenTo,
  eventOwnedBy,
  listItemOpenTo,
  listOpenTo,
  questOpenTo,
} from "@/accounts/owner-scope.ts";
import { type Database, getDb, type Transaction } from "@/db/client.ts";
import { databaseNow } from "@/db/database-clock.ts";
import { expireReads, keepRead } from "@/db/read-cache.ts";
import { events } from "@/db/tables/events.ts";
import { fighters, fightRecords } from "@/db/tables/fights.ts";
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
  FIGHTER_HISTORY,
  FIGHTER_ID,
  type Fight,
  type Fighter,
  type FightId,
  type FightScope,
  fightDeadline,
  SETTLED_FIGHT,
  type SettledFight,
} from "@/fights/fight.ts";
import { type MonsterId, monsterById } from "@/fights/monsters.ts";
import {
  type Activity,
  type ActivityFacts,
  type ActivityReplay,
  type QuestRef,
  type RecordedEvent,
  replayActivity,
  type WatchedTask,
} from "@/health/health.ts";
import { parseQuestId, parseUserId, type QuestId, type UserId } from "@/ids.ts";
import { LIST_ID } from "@/lists/list.ts";
import { checkedOffAt } from "@/lists/quest-today.ts";
import {
  addDays,
  CADENCES,
  type Cadence,
  localDate,
  startOfDate,
} from "@/streaks/streaks.ts";

// The longest period, a month, can start this many days before it ends, so
// check-offs this long before a user's health began can still save a
// period that ends after it.
const LONGEST_PERIOD_DAYS = 31;
const MILLISECONDS_PER_SECOND = 1000;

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
    .select({
      id: quests.id,
      name: quests.name,
      timeZone: users.timeZone,
    })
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
      item = items.get(`${row.questId ?? "null"} ${row.source}`);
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
        taskKey: `${row.questId ?? "null"} ${row.source}`,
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

// The tasks of quests open to the user in Home's order, with check-off
// moments for replaying missed periods and whether each task is done now.
async function watchedTasks(
  db: Database,
  user: UserId,
  { since, now }: { readonly since: Date; readonly now: Date },
  endedQuests: readonly QuestId[],
): Promise<readonly WatchedTask[]> {
  const rows = await db
    .select({
      questId: quests.id,
      questName: quests.name,
      status: quests.status,
      timeZone: users.timeZone,
      joinedAt: questMembers.joinedAt,
      number: listItems.taskNumber,
      list: listItems.listId,
      text: listItems.text,
      recurring: listItems.recurring,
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
        isNotNull(listItems.taskNumber),
      ),
    )
    .orderBy(
      asc(quests.createdAt),
      asc(quests.id),
      asc(lists.position),
      asc(listItems.position),
      asc(listItems.id),
    );
  const ended = new Set<string>(endedQuests);
  const questIds = [
    ...new Set(
      rows.flatMap(({ questId, status, recurring }) => {
        if (recurring && (status === "active" || ended.has(questId))) {
          return [questId];
        }
        return [];
      }),
    ),
  ];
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
    const key = `${questId ?? "null"} ${source}`;
    moments.set(key, [...(moments.get(key) ?? []), gainedAt]);
  }
  return rows.flatMap((row) => {
    const questId = parseQuestId(row.questId);
    const list = LIST_ID.safeParse(row.list).data;
    if (questId === undefined || list === undefined || row.number === null) {
      return [];
    }
    let watchedFrom = since;
    if (row.joinedAt !== null && row.joinedAt > since) {
      watchedFrom = row.joinedAt;
    }
    let cadence: Cadence | undefined;
    if (row.recurring) {
      cadence = cadenceOf(row.cadence);
    }
    return [
      {
        key: `${row.questId} ${row.number}`,
        quest: { id: questId, name: row.questName },
        list,
        text: row.text,
        cadence,
        recurringSince: row.recurringSince ?? undefined,
        createdAt: row.createdAt,
        timeZone: row.timeZone,
        watchedFrom,
        done: row.done,
        active: row.status === "active",
        checkOffs: moments.get(`${row.questId} ${row.number}`) ?? [],
      },
    ];
  });
}

interface StoreFight extends Fight {
  readonly actorIds: readonly UserId[];
}

const starters = alias(users, "fight_starters");
const fleers = alias(users, "fight_fleers");
const closers = alias(users, "fight_closers");

async function fightFacts(
  db: Database,
  user: UserId,
  open: ReadonlyMap<QuestId, OpenQuest>,
  { since, now }: { readonly since: Date; readonly now: Date },
): Promise<readonly StoreFight[]> {
  const openQuestIds = [...open.keys()];
  const latestQuestFights = db
    .selectDistinctOn([fightRecords.questId], { id: fightRecords.id })
    .from(fightRecords)
    .where(
      and(
        inArray(fightRecords.questId, openQuestIds),
        lte(fightRecords.startedAt, now),
      ),
    )
    .orderBy(
      asc(fightRecords.questId),
      desc(fightRecords.startedAt),
      desc(fightRecords.id),
    );
  const rows = await db
    .select({
      record: fightRecords,
      starter: sql<
        string | null
      >`coalesce(${starters.name}, ${starters.email})`,
      fleer: sql<string | null>`coalesce(${fleers.name}, ${fleers.email})`,
      closer: sql<string | null>`coalesce(${closers.name}, ${closers.email})`,
    })
    .from(fightRecords)
    .leftJoin(starters, eq(starters.id, fightRecords.startedBy))
    .leftJoin(fleers, eq(fleers.id, fightRecords.fledBy))
    .leftJoin(closers, eq(closers.id, fightRecords.closedBy))
    .where(
      and(
        or(
          and(
            isNull(fightRecords.questId),
            eq(fightRecords.userId, user),
            gte(fightRecords.startedAt, since),
          ),
          and(
            isNull(fightRecords.settled),
            inArray(fightRecords.questId, openQuestIds),
          ),
          inArray(
            fightRecords.id,
            db
              .select({ id: fighters.fightId })
              .from(fighters)
              .where(eq(fighters.userId, user)),
          ),
          inArray(fightRecords.id, latestQuestFights),
          sql`${fightRecords.settled}->'participants' ? ${user}`,
        ),
        lte(fightRecords.startedAt, now),
      ),
    )
    .orderBy(asc(fightRecords.startedAt), asc(fightRecords.id));
  const roster = await db
    .select()
    .from(fighters)
    .where(
      and(
        eq(fighters.userId, user),
        inArray(
          fighters.fightId,
          rows
            .filter(({ record }) => record.settled === null)
            .map(({ record }) => record.id),
        ),
      ),
    )
    .orderBy(asc(fighters.joinedAt), asc(fighters.id));
  const byFight = new Map<string, Fighter[]>();
  for (const entry of roster) {
    let history: Fighter["history"];
    if (entry.history !== null) {
      history = FIGHTER_HISTORY.parse(entry.history);
    }
    const fighter = { ...entry, id: FIGHTER_ID.parse(entry.id), history };
    byFight.set(entry.fightId, [
      ...(byFight.get(entry.fightId) ?? []),
      fighter,
    ]);
  }

  return rows.flatMap(({ record, starter, fleer, closer }) => {
    const monster = monsterById(record.monster);
    const id = FIGHT_ID.safeParse(record.id).data;
    if (id === undefined || monster === undefined) {
      return [];
    }
    let settled: Fight["settled"];
    if (record.settled !== null) {
      settled = SETTLED_FIGHT.parse(record.settled);
    }
    let fledAt: Date | null = null;
    let fledBy: string | undefined;
    if (record.fledAt !== null && record.fledAt <= now) {
      ({ fledAt } = record);
      fledBy = fleer ?? undefined;
    }
    if (
      record.closedAt !== null &&
      record.closedAt <= now &&
      (fledAt === null || record.closedAt < fledAt)
    ) {
      fledAt = record.closedAt;
      fledBy = closer ?? undefined;
    }
    const questId = parseQuestId(record.questId ?? "");
    const fight: StoreFight = {
      id,
      monster,
      startedAt: record.startedAt,
      deadline: record.deadline ?? undefined,
      fledAt,
      settled,
      fighters: byFight.get(id) ?? [],
      actorIds: [],
    };
    if (questId === undefined) {
      return [fight];
    }
    const quest = open.get(questId);
    if (quest === undefined) {
      return [{ ...fight, quest: null }];
    }
    return [
      {
        ...fight,
        quest: { id: quest.id, name: quest.name },
        startedBy: starter ?? undefined,
        fledBy,
        actorIds: [record.startedBy, record.fledBy, record.closedBy].flatMap(
          (actor) => parseUserId(actor ?? "") ?? [],
        ),
      },
    ];
  });
}

async function fightersIn(
  db: Database,
  ids: readonly FightId[],
): Promise<readonly UserId[]> {
  if (ids.length === 0) {
    return [];
  }
  const rows = await db
    .selectDistinct({ id: fighters.userId })
    .from(fighters)
    .where(inArray(fighters.fightId, ids));
  return rows.flatMap(({ id }) => parseUserId(id) ?? []);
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

interface ReplayRead extends ActivityReplay {
  readonly latest: readonly Fight[];
  readonly accounts: readonly UserId[];
  readonly open: readonly QuestId[];
  readonly secondsLeft: number;
}

interface StoreFacts extends ActivityFacts {
  readonly fights: readonly StoreFight[];
  readonly open: ReadonlyMap<QuestId, OpenQuest>;
}

async function factsFor(
  db: Database,
  user: UserId,
  now: Date,
): Promise<StoreFacts> {
  const [me] = await db
    .select({
      since: users.healthSince,
      timeZone: users.timeZone,
      name: sql<string>`coalesce(${users.name}, ${users.email})`,
    })
    .from(users)
    .where(eq(users.id, user));
  const since = me?.since ?? now;
  const timeZone = me?.timeZone ?? "UTC";
  const open = await openQuests(db, user);
  const fights = await fightFacts(db, user, open, { since, now });
  const endedQuests = fights.flatMap(({ quest, fledAt, settled }) => {
    if (
      quest !== undefined &&
      quest !== null &&
      fledAt !== null &&
      settled === undefined
    ) {
      return [quest.id];
    }
    return [];
  });
  const recorded = await recordedEvents(db, user, { since, timeZone }, open);
  const tasks = await watchedTasks(db, user, { since, now }, endedQuests);
  const counts = await countRecordedEvents(db, user);
  return {
    now,
    since,
    timeZone,
    counts,
    events: recorded,
    tasks,
    fights,
    open,
    name: me?.name ?? "",
  };
}

// A fighter’s earlier fights affect when they reach zero health. Follow
// unsettled fights to load the fighters whose activity can change the replay.
async function collectFacts(
  db: Database,
  now: Date,
  pending: readonly UserId[],
  state: {
    readonly facts: Map<UserId, StoreFacts>;
    readonly visited: Set<FightId>;
  },
): Promise<ReadonlyMap<UserId, StoreFacts>> {
  const { facts, visited } = state;
  const [user, ...remaining] = pending;
  if (user === undefined) {
    return facts;
  }
  const own = await factsFor(db, user, now);
  facts.set(user, own);
  const shared = own.fights.flatMap(({ id, settled, quest }) => {
    if (settled !== undefined || quest === undefined || visited.has(id)) {
      return [];
    }
    visited.add(id);
    return [id];
  });
  const next = await fightersIn(db, shared);
  const unread = new Set(
    [...remaining, ...next].filter((id) => !facts.has(id)),
  );
  return collectFacts(db, now, [...unread], state);
}

async function replayFrom(
  db: Database,
  user: UserId,
  now: Date,
): Promise<ReplayRead> {
  const facts = await collectFacts(db, now, [user], {
    facts: new Map(),
    visited: new Set(),
  });
  const open = new Set<QuestId>();
  const accounts = new Set(facts.keys());
  const timeZones = new Set<string>();
  for (const each of facts.values()) {
    timeZones.add(each.timeZone);
    for (const { actorIds } of each.fights) {
      for (const actor of actorIds) {
        accounts.add(actor);
      }
    }
    for (const quest of each.open.values()) {
      open.add(quest.id);
      timeZones.add(quest.timeZone);
    }
  }
  const deadlines = [...facts.values()].flatMap(({ fights }) =>
    fights.flatMap(({ deadline, settled }) => {
      if (settled === undefined && deadline !== undefined && deadline > now) {
        return [deadline];
      }
      return [];
    }),
  );
  const nextChanges = [...timeZones].map((zone) =>
    startOfDate(addDays(localDate(now, zone), 1), zone),
  );
  const secondsLeft = Math.min(
    ...[...nextChanges, ...deadlines].map((change) =>
      Math.max(
        1,
        Math.floor(
          (change.getTime() - now.getTime()) / MILLISECONDS_PER_SECOND,
        ),
      ),
    ),
  );
  return {
    ...replayActivity(user, facts),
    open: [...open],
    secondsLeft,
    latest:
      facts.get(user)?.fights.filter(({ settled }) => settled === undefined) ??
      [],
    accounts: [...accounts],
  };
}

function readReplay(user: UserId, now?: Date): Promise<ReplayRead> {
  return withAppErrors("readActivity", () =>
    getDb().transaction(
      async (tx) => replayFrom(tx, user, now ?? (await databaseNow(tx))),
      {
        isolationLevel: "repeatable read",
        accessMode: "read only",
      },
    ),
  );
}

async function readActivity(user: UserId, now: Date): Promise<Activity> {
  return (await readReplay(user, now)).activity;
}

async function readActivityNow(user: UserId): Promise<Activity> {
  "use cache";
  const { activity, accounts, open, secondsLeft } = await readReplay(user);
  keepRead(user, open, secondsLeft, accounts);
  return activity;
}

type FightChange =
  | {
      readonly kind: "start";
      readonly monster: MonsterId;
      readonly quest?: FightScope;
    }
  | {
      readonly kind: "join" | "flee" | "undo-flee";
      readonly fight: FightId;
      readonly quest?: FightScope;
    };

async function settleFight(
  tx: Transaction,
  fight: FightId,
  settled: SettledFight,
  now: Date,
): Promise<void> {
  await tx
    .update(fightRecords)
    .set({ settled })
    .where(eq(fightRecords.id, fight));
  const results = JSON.stringify(settled.participants);
  const result = sql`(${results}::jsonb -> ${fighters.userId}::text)`;
  await tx
    .update(fighters)
    .set({
      leftAt: sql`coalesce((${result}->>'endedAt')::timestamptz, ${now.toISOString()}::timestamptz)`,
      reason: sql`coalesce(${result}->>'outcome', ${settled.outcome})`,
    })
    .where(and(eq(fighters.fightId, fight), isNull(fighters.leftAt)));
}

// A result can change on a late check-off. Freeze it once the fighter
// moves on, so editing the earlier task cannot put them in two fights.
async function releaseFightSlot(
  tx: Transaction,
  replay: ReplayRead,
  now: Date,
  alreadySettled?: FightId,
): Promise<boolean> {
  const fight = replay.latest.find(
    (each) =>
      each.id !== alreadySettled &&
      each.fighters.some(({ leftAt }) => leftAt === null),
  );
  const fighter = fight?.fighters.find(({ leftAt }) => leftAt === null);
  if (fight === undefined || fighter === undefined) {
    return true;
  }
  const result = replay.results.get(fight.id);
  if (result !== undefined) {
    await settleFight(tx, fight.id, result, now);
    return true;
  }
  const replayed = replay.fighters.get(fighter.id);
  if (replayed?.defeat === undefined) {
    return false;
  }
  await tx
    .update(fighters)
    .set({ leftAt: replayed.defeat, reason: "defeated", history: replayed })
    .where(eq(fighters.id, fighter.id));
  return true;
}

interface FightWrite {
  readonly user: UserId;
  readonly now: Date;
  readonly replay: ReplayRead;
}

async function startFight(
  tx: Transaction,
  { user, now, replay }: FightWrite,
  change: Extract<FightChange, { kind: "start" }>,
): Promise<FightId | undefined> {
  const { quest: scope, monster: monsterId } = change;
  const { activity } = replay;
  const monster = monsterById(monsterId);
  let taskCount = activity.homeFightTasks;
  if (scope !== undefined) {
    if (activity.questFights.some(({ quest }) => quest.id === scope)) {
      return;
    }
    taskCount = activity.questFightTasks.get(scope) ?? 0;
  }
  if (
    activity.fight !== undefined ||
    taskCount === 0 ||
    activity.health === 0 ||
    monster === undefined ||
    monster.circle > activity.experience.circle
  ) {
    return;
  }
  const latest = replay.latest.find(
    ({ quest }) => quest !== null && quest?.id === scope,
  );
  if (latest !== undefined) {
    const settled = replay.results.get(latest.id);
    if (settled === undefined) {
      return;
    }
    await settleFight(tx, latest.id, settled, now);
  }
  if (!(await releaseFightSlot(tx, replay, now, latest?.id))) {
    return;
  }
  const values = {
    startedBy: user,
    monster: monster.id,
    startedAt: now,
    deadline: fightDeadline(monster, now),
  };
  let owner: UserId | undefined;
  if (scope === undefined) {
    owner = user;
  }
  const [fight] = await tx
    .insert(fightRecords)
    .values({ ...values, userId: owner, questId: scope })
    .returning({ id: fightRecords.id });
  const id = FIGHT_ID.parse(fight?.id);
  await tx
    .insert(fighters)
    .values({ fightId: id, userId: user, joinedAt: now });
  return id;
}

async function undoFlee(
  tx: Transaction,
  { user, now, replay }: FightWrite,
  fight: Fight,
): Promise<boolean> {
  if (
    fight.fledAt !== null ||
    (fight.deadline !== undefined && fight.deadline <= now) ||
    replay.activity.fight !== undefined ||
    replay.activity.health === 0
  ) {
    return false;
  }
  const result = replay.results.get(fight.id);
  if (result?.outcome === "slaying") {
    return false;
  }
  const [latest] = await tx
    .select()
    .from(fighters)
    .where(eq(fighters.userId, user))
    .orderBy(desc(fighters.joinedAt), desc(fighters.leftAt))
    .limit(1);
  if (
    latest?.fightId !== fight.id ||
    latest.reason !== "fled" ||
    latest.leftAt === null
  ) {
    return false;
  }
  if (!(await releaseFightSlot(tx, replay, now))) {
    return false;
  }
  await tx
    .update(fighters)
    .set({ leftAt: null, reason: null })
    .where(eq(fighters.id, latest.id));
  return true;
}

async function changeWithin(
  tx: Transaction,
  user: UserId,
  change: FightChange,
): Promise<FightId | undefined> {
  const scope = change.quest;
  // Match the account-before-quest lock order of list and status writers.
  const [me] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, user))
    .for("update");
  if (me === undefined) {
    return;
  }
  if (scope !== undefined) {
    const [quest] = await tx
      .select({ status: quests.status })
      .from(quests)
      .where(and(eq(quests.id, scope), questOpenTo(user)))
      .for("update");
    if (quest?.status !== "active") {
      return;
    }
  }
  const now = await databaseNow(tx, sql`statement_timestamp()`);
  const replay = await replayFrom(tx, user, now);
  const { activity } = replay;
  if (change.kind === "start") {
    return startFight(tx, { user, now, replay }, change);
  }
  const fight = replay.latest.find(
    ({ id, quest }) =>
      id === change.fight && quest !== null && quest?.id === scope,
  );
  if (fight === undefined) {
    return;
  }
  if (change.kind === "join") {
    if (
      scope !== undefined &&
      activity.fight === undefined &&
      activity.health > 0 &&
      activity.questFights.some(({ id }) => id === fight.id) &&
      (await releaseFightSlot(tx, replay, now))
    ) {
      await tx
        .insert(fighters)
        .values({ fightId: fight.id, userId: user, joinedAt: now });
      return fight.id;
    }
    return;
  }
  if (change.kind === "undo-flee") {
    if (await undoFlee(tx, { user, now, replay }, fight)) {
      return fight.id;
    }
    return;
  }
  if (activity.fight?.id !== fight.id) {
    return;
  }
  const [departing] = await tx
    .update(fighters)
    .set({ leftAt: now, reason: "fled" })
    .where(
      and(
        eq(fighters.fightId, fight.id),
        eq(fighters.userId, user),
        isNull(fighters.leftAt),
      ),
    )
    .returning({ id: fighters.id });
  if (departing !== undefined) {
    return fight.id;
  }
  return undefined;
}

const FIGHT_WRITE_RETRIES = 3;
const WRITE_CONFLICT = z.object({
  code: z.string(),
  constraint: z.string().optional(),
});

function canRetryFightWrite(error: unknown): boolean {
  if (error instanceof DrizzleQueryError) {
    return canRetryFightWrite(error.cause);
  }
  const conflict = WRITE_CONFLICT.safeParse(error).data;
  // Concurrent starts can also surface as a uniqueness conflict when both
  // transactions took their snapshots before either acquired the scope lock.
  return (
    conflict?.code === "40001" ||
    (conflict?.code === "23505" &&
      (conflict.constraint === "fights_one_unsettled_home_idx" ||
        conflict.constraint === "fights_one_unsettled_quest_idx" ||
        conflict.constraint === "fighters_one_active_idx"))
  );
}

async function saveFightChange(
  user: UserId,
  change: FightChange,
  retries: number,
): Promise<readonly UserId[] | undefined> {
  try {
    return await getDb().transaction(
      async (tx) => {
        const saved = await changeWithin(tx, user, change);
        let accounts: readonly UserId[] | undefined;
        if (saved !== undefined) {
          accounts = await fightersIn(tx, [saved]);
        }
        return accounts;
      },
      {
        isolationLevel: "serializable",
      },
    );
  } catch (error) {
    if (retries > 0 && canRetryFightWrite(error)) {
      return saveFightChange(user, change, retries - 1);
    }
    throw error;
  }
}

async function changeFight(
  user: UserId,
  change: FightChange,
): Promise<boolean> {
  const accounts = await withAppErrors("change fight", () =>
    saveFightChange(user, change, FIGHT_WRITE_RETRIES),
  );
  if (accounts === undefined) {
    return false;
  }
  expireReads({
    accounts,
    quests: [change.quest].flatMap((id) => id ?? []),
  });
  return true;
}

// Called with the quest locked, in the transaction that ends it. The
// closure survives Restore quest and cannot be undone by a Flee form.
async function closeQuestFight(
  tx: Transaction,
  user: UserId,
  quest: QuestId,
): Promise<void> {
  const now = await databaseNow(tx, sql`statement_timestamp()`);
  const closed = await tx
    .update(fightRecords)
    .set({ closedAt: now, closedBy: user })
    .where(
      and(
        eq(fightRecords.questId, quest),
        isNull(fightRecords.settled),
        isNull(fightRecords.closedAt),
      ),
    )
    .returning({ id: fightRecords.id });
  await tx
    .update(fighters)
    .set({ leftAt: now, reason: "closed" })
    .where(
      and(
        inArray(
          fighters.fightId,
          closed.map(({ id }) => id),
        ),
        isNull(fighters.leftAt),
      ),
    );
}

// Preserve the fight history that would become inaccessible on removal.
async function removeQuestFighter(
  tx: Transaction,
  user: UserId,
  quest: QuestId,
): Promise<void> {
  const now = await databaseNow(tx, sql`statement_timestamp()`);
  const replay = await replayFrom(tx, user, now);
  const fight = replay.latest.find((each) => each.quest?.id === quest);
  if (fight === undefined || fight.fighters.length === 0) {
    return;
  }
  const result = replay.results.get(fight.id);
  if (result !== undefined) {
    await settleFight(tx, fight.id, result, now);
    return;
  }
  await Promise.all(
    fight.fighters.map(async (fighter) => {
      const history = replay.fighters.get(fighter.id);
      let { leftAt, reason } = fighter;
      if (leftAt === null) {
        leftAt = history?.defeat ?? now;
        reason = "removed";
        if (history?.defeat !== undefined) {
          reason = "defeated";
        }
      }
      if (reason === "fled") {
        reason = "removed";
      }
      await tx
        .update(fighters)
        .set({ leftAt, reason, history })
        .where(eq(fighters.id, fighter.id));
    }),
  );
}

export {
  changeFight,
  closeQuestFight,
  readActivity,
  readActivityNow,
  removeQuestFighter,
};
