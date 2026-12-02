// Replays a user's health, Home fights and Activity Log from their facts.
// Nothing runs at midnight. Late check-offs count inside their period.
import {
  EVENT_KIND_WEIGHTS,
  type EventCounts,
  type Experience,
  experienceOf,
  type RecordedEventKind,
} from "@/experience/experience.ts";
import type {
  Fight,
  HomeFight,
  MissedPeriods,
  SettledFight,
} from "@/fights/home-fight.ts";
import type { Monster } from "@/fights/monsters.ts";
import type { QuestId } from "@/ids.ts";
import {
  addDays,
  addPeriods,
  type Cadence,
  type LocalDate,
  localDate,
  periodOf,
  startOfDate,
} from "@/streaks/streaks.ts";

const MAX_HEALTH = 100;
const HEALING = 1;

interface QuestRef {
  readonly id: QuestId;
  readonly name: string;
}

// One of the user's events since their health began. gainedAt is when it
// counts, recordedAt when they did it. A check-off of a recurring task
// carries its cadence; one of a one-off task, or of a task that is gone,
// has none. timeZone is the quest owner's, whose midnights end its periods.
// quest and subject (the task's or list item's text) are undefined once
// they are gone.
interface RecordedEvent {
  readonly id: string;
  readonly event: RecordedEventKind;
  readonly taskKey: string;
  readonly cadence: Cadence | undefined;
  readonly gainedAt: Date;
  readonly recordedAt: Date;
  readonly timeZone: string;
  readonly quest: QuestRef | undefined;
  readonly subject: string | undefined;
  readonly list: string | undefined;
}

// A recurring task that can damage the user: one in an Active quest open
// to them. Periods that end by watchedFrom, when their health began or they
// joined the quest, do them no damage. done says whether it is checked off
// in its current period. checkOffs holds when each of its check-offs
// counts, a moment in the period it is for.
interface WatchedTask {
  readonly key: string;
  readonly quest: QuestRef;
  readonly text: string;
  readonly cadence: Cadence;
  readonly createdAt: Date;
  readonly timeZone: string;
  readonly watchedFrom: Date;
  readonly done: boolean;
  readonly checkOffs: readonly Date[];
}

// What health and the Activity Log are worked out from: the moment, when
// the user's health began, their time zone, which sets the log's days,
// their experience now, their events since their health began and the
// recurring tasks that can damage them.
interface ActivityFacts {
  readonly now: Date;
  readonly since: Date;
  readonly timeZone: string;
  readonly counts: EventCounts;
  readonly events: readonly RecordedEvent[];
  readonly tasks: readonly WatchedTask[];
  readonly fights: readonly Fight[];
}

// What an entry did: health and experience it gave, or took when negative.
interface EntryChange {
  readonly at: Date;
  readonly health: number;
  readonly experience: number;
}

// One line of the Activity Log: an event, or the damage one quest's missed
// tasks did at the end of their period. A check-off made after its period
// ended is at the end of that period, and says the date it was made
// (madeOn).
type ActivityEntry = EntryChange &
  (
    | {
        readonly kind: "checking-off";
        readonly quest: QuestRef | undefined;
        readonly task: string | undefined;
        readonly madeOn: LocalDate | undefined;
        readonly monster: Monster | undefined;
      }
    | {
        readonly kind: "adding";
        readonly quest: QuestRef | undefined;
        readonly item: string | undefined;
        readonly list: string | undefined;
      }
    | {
        readonly kind: "completing-quests";
        readonly quest: QuestRef | undefined;
      }
    | {
        readonly kind: "writing";
        readonly eventId: string;
        readonly quest: QuestRef | undefined;
      }
    | {
        readonly kind: "missing";
        readonly quest: QuestRef | undefined;
        readonly tasks: readonly string[];
        readonly cadence: Cadence;
        readonly monster: Monster;
      }
    | {
        readonly kind: "fight-started" | SettledFight["outcome"];
        readonly monster: Monster;
        readonly quest?: undefined;
      }
  );

interface Standing {
  readonly health: number;
  readonly experience: number;
}

// A day of the log in the user's time zone: its entries, oldest first,
// and where the user stood at its start and its end, or now for today.
interface ActivityDay {
  readonly date: LocalDate;
  readonly entries: readonly ActivityEntry[];
  readonly start: Standing;
  readonly end: Standing;
}

// The damage one quest's recurring tasks will do at the coming midnight
// unless someone checks them off first.
interface AtStake {
  readonly monster: Monster;
  readonly quest: QuestRef;
  readonly tasks: readonly string[];
  readonly health: number;
}

// The user's health now and their Activity Log: today, which began at
// todayBegan, first, always, then each earlier day with an entry, back to
// when their health began. Its days are in the user's time zone.
interface Activity {
  readonly experience: Experience;
  readonly fight: HomeFight | undefined;
  readonly result: SettledFight | undefined;
  readonly recurringTasks: number;
  readonly health: number;
  readonly timeZone: string;
  readonly today: LocalDate;
  readonly todayBegan: Date;
  readonly days: readonly ActivityDay[];
  readonly atStake: readonly AtStake[];
}

// Today's damage and healing, for Home: how much and from which tasks.
interface TodayTotals {
  readonly damage: {
    readonly amount: number;
    readonly tasks: readonly string[];
    readonly monsters: readonly string[];
  };
  readonly healing: {
    readonly amount: number;
    readonly tasks: readonly string[];
  };
}

function clampHealth(health: number): number {
  return Math.min(MAX_HEALTH, Math.max(0, health));
}

// When an event counts in the log. A check-off made after its period
// ended counts at the last moment of that period, just before the
// midnight that ended it.
// Every other event counts when it was made.
function countedAt(event: RecordedEvent): Date {
  const { cadence, timeZone } = event;
  if (event.event !== "checking-off" || cadence === undefined) {
    return event.recordedAt;
  }
  const period = periodOf(localDate(event.gainedAt, timeZone), cadence);
  const end = startOfDate(addPeriods(period, cadence, 1), timeZone);
  const last = new Date(end.getTime() - 1);
  if (event.recordedAt < end) {
    return event.recordedAt;
  }
  return last;
}

// The entry an event makes, at the moment it counts. timeZone is the
// user's, whose dates the log reads in.
function eventEntry(
  event: RecordedEvent,
  at: Date,
  timeZone: string,
  monster: Monster | undefined,
): ActivityEntry {
  const experience = EVENT_KIND_WEIGHTS[event.event];
  if (event.event === "checking-off") {
    let madeOn: LocalDate | undefined;
    if (at < event.recordedAt) {
      madeOn = localDate(event.recordedAt, timeZone);
    }
    let health = 0;
    if (event.cadence === undefined) {
      health = HEALING;
    }
    return {
      kind: "checking-off",
      at,
      health,
      experience,
      monster,
      quest: event.quest,
      task: event.subject,
      madeOn,
    };
  }
  if (event.event === "adding") {
    return {
      kind: "adding",
      at,
      health: 0,
      experience,
      quest: event.quest,
      item: event.subject,
      list: event.list,
    };
  }
  if (event.event === "writing") {
    return {
      kind: "writing",
      eventId: event.id,
      at,
      health: 0,
      experience,
      quest: event.quest,
    };
  }
  return {
    kind: event.event,
    at,
    health: 0,
    experience,
    quest: event.quest,
  };
}

// The periods a task missed that damage the user: each period, from the
// one it was added in to the one before its current period, that ended
// after watchedFrom with no check-off for it, whenever made. Each comes as
// the moment it ended.
function missedPeriodEnds(
  task: WatchedTask,
  since: Date,
  now: Date,
): readonly Date[] {
  const { cadence, timeZone } = task;
  const checkedPeriods = new Set(
    task.checkOffs.map((each) => periodOf(localDate(each, timeZone), cadence)),
  );
  const added = periodOf(localDate(task.createdAt, timeZone), cadence);
  let { watchedFrom } = task;
  if (since > watchedFrom) {
    watchedFrom = since;
  }
  const watched = periodOf(localDate(watchedFrom, timeZone), cadence);
  const current = periodOf(localDate(now, timeZone), cadence);
  const ends: Date[] = [];
  let period = added;
  if (watched > period) {
    period = watched;
  }
  while (period < current) {
    const next = addPeriods(period, cadence, 1);
    const end = startOfDate(next, timeZone);
    if (!checkedPeriods.has(period) && end > watchedFrom) {
      ends.push(end);
    }
    period = next;
  }
  return ends;
}

// The damage entries: one for each quest and moment some of its tasks'
// periods ended missed, naming those tasks in list order.
function missedPeriods(
  tasks: readonly WatchedTask[],
  since: Date,
  now: Date,
): readonly MissedPeriods[] {
  const grouped = new Map<string, MissedPeriods>();
  for (const task of tasks) {
    for (const end of missedPeriodEnds(task, since, now)) {
      const key = `${task.quest.id} ${end.getTime()} ${task.cadence}`;
      const group: MissedPeriods = grouped.get(key) ?? {
        quest: task.quest,
        at: end,
        cadence: task.cadence,
        tasks: [],
      };
      group.tasks.push(task.text);
      grouped.set(key, group);
    }
  }
  return [...grouped.values()];
}

function damageEntry(missed: MissedPeriods, monster: Monster): ActivityEntry {
  return {
    ...missed,
    monster,
    kind: "missing",
    health: -monster.attack * missed.tasks.length,
    experience: 0,
  };
}

function fightEntry(
  kind: "fight-started" | SettledFight["outcome"],
  at: Date,
  monster: Monster,
): ActivityEntry {
  let experience = 0;
  if (kind === "slaying") {
    experience = monster.hitPoints;
  }
  return { kind, at, monster, health: 0, experience };
}

type PendingEntry =
  | {
      readonly kind: "event";
      readonly at: Date;
      readonly counted: Date;
      readonly event: RecordedEvent;
    }
  | {
      readonly kind: "missed";
      readonly at: Date;
      readonly missed: MissedPeriods;
    }
  | {
      readonly kind: "fixed";
      readonly at: Date;
      readonly entry: ActivityEntry;
    };

function isMidnight(entry: PendingEntry): boolean {
  return (
    entry.kind === "missed" ||
    (entry.kind === "fixed" &&
      (entry.entry.kind === "missing" || entry.entry.kind === "defeated"))
  );
}

function byTime(a: PendingEntry, b: PendingEntry): number {
  return (
    a.at.getTime() - b.at.getTime() ||
    Number(isMidnight(b)) - Number(isMidnight(a))
  );
}

interface Replay {
  readonly entries: readonly ActivityEntry[];
  readonly fight: HomeFight | undefined;
  readonly result: SettledFight | undefined;
}

// Earlier fights supply their saved result. The latest fight still reacts
// to check-offs, unchecks, and the current scope of Home's Streaks.
function replay(facts: ActivityFacts): Replay {
  const { now, since, timeZone, fights, tasks } = facts;
  const watched = new Map(tasks.map((task) => [task.key, task]));
  const pending: PendingEntry[] = facts.events
    .filter((event) => event.recordedAt >= since && event.recordedAt <= now)
    .map((event) => {
      const counted = countedAt(event);
      let at = counted;
      if (counted < since) {
        at = event.recordedAt;
      }
      return { kind: "event", at, counted, event };
    });
  const savedHits = new Map<string, Monster>();
  function fixed(entry: ActivityEntry): void {
    pending.push({ kind: "fixed", at: entry.at, entry });
  }
  let latest: Fight | undefined;
  for (const fight of fights) {
    fixed(fightEntry("fight-started", fight.startedAt, fight.monster));
    if (fight.settled === undefined) {
      latest = fight;
    } else {
      for (const hit of fight.settled.hits) {
        savedHits.set(hit, fight.monster);
      }
      for (const missed of fight.settled.damage) {
        fixed(damageEntry(missed, fight.monster));
      }
      fixed(
        fightEntry(fight.settled.outcome, fight.settled.endedAt, fight.monster),
      );
    }
  }
  const entries: ActivityEntry[] = [];
  if (latest === undefined) {
    for (const item of pending.sort(byTime)) {
      if (item.kind === "fixed") {
        entries.push(item.entry);
      } else if (item.kind === "event") {
        entries.push(
          eventEntry(
            item.event,
            item.at,
            timeZone,
            savedHits.get(item.event.id),
          ),
        );
      }
    }
    return { entries, fight: undefined, result: undefined };
  }
  const { id, monster, startedAt, fledAt } = latest;
  const until = fledAt ?? now;
  for (const missed of missedPeriods(tasks, startedAt, until)) {
    pending.push({ kind: "missed", at: missed.at, missed });
  }
  const hits: string[] = [];
  const damage: MissedPeriods[] = [];
  let health = MAX_HEALTH;
  let result: SettledFight | undefined;
  function end(outcome: SettledFight["outcome"], at: Date): void {
    result = { outcome, endedAt: at, hits, damage };
    entries.push(fightEntry(outcome, at, monster));
  }

  const ordered = pending.sort(byTime);
  for (const [index, item] of ordered.entries()) {
    if (fledAt !== null && result === undefined && item.at > fledAt) {
      end("fled", fledAt);
    }
    if (item.kind === "fixed") {
      entries.push(item.entry);
      health = clampHealth(health + item.entry.health);
    } else if (item.kind === "missed" && result === undefined) {
      damage.push(item.missed);
      const entry = damageEntry(item.missed, monster);
      entries.push(entry);
      health = clampHealth(health + entry.health);
      const next = ordered[index + 1];
      if (
        health === 0 &&
        (next?.kind !== "missed" || next.at.getTime() !== item.at.getTime())
      ) {
        end("defeated", item.at);
      }
    } else if (item.kind === "event") {
      const { event, at } = item;
      const task = watched.get(event.taskKey);
      const hit =
        result === undefined &&
        item.counted > startedAt &&
        event.event === "checking-off" &&
        event.cadence !== undefined &&
        task !== undefined &&
        at >= task.createdAt &&
        at >= task.watchedFrom;
      let hitMonster = savedHits.get(event.id);
      if (hit) {
        hitMonster = monster;
        hits.push(event.id);
      }
      const entry = eventEntry(event, at, timeZone, hitMonster);
      entries.push(entry);
      health = clampHealth(health + entry.health);
      if (hit && hits.length === monster.hitPoints) {
        end("slaying", at);
      }
    }
  }
  if (fledAt !== null && result === undefined) {
    end("fled", fledAt);
  }
  let fight: HomeFight | undefined;
  if (result === undefined) {
    fight = { id, monster, hitPointsLeft: monster.hitPoints - hits.length };
  }
  return { entries, fight, result };
}

// The day of the log an entry belongs to. Damage lands at the midnight that
// ends its period, so it closes the day before.
function dayOf(entry: ActivityEntry, timeZone: string): LocalDate {
  if (entry.kind === "missing" || entry.kind === "defeated") {
    return localDate(new Date(entry.at.getTime() - 1), timeZone);
  }
  return localDate(entry.at, timeZone);
}

// The damage due at the coming midnight, by quest: each watched task not
// checked off whose current period ends at its quest's next midnight.
function atStakeTonight(
  tasks: readonly WatchedTask[],
  now: Date,
  fight: HomeFight | undefined,
): readonly AtStake[] {
  if (fight === undefined) {
    return [];
  }
  const { monster } = fight;
  const grouped = new Map<QuestId, { quest: QuestRef; tasks: string[] }>();
  for (const task of tasks) {
    const today = localDate(now, task.timeZone);
    const ends = addPeriods(today, task.cadence, 1);
    if (!task.done && ends === addDays(today, 1)) {
      const group = grouped.get(task.quest.id) ?? {
        quest: task.quest,
        tasks: [],
      };
      group.tasks.push(task.text);
      grouped.set(task.quest.id, group);
    }
  }
  return [...grouped.values()].map(({ quest, tasks: due }) => ({
    quest,
    tasks: due,
    health: -monster.attack * due.length,
    monster,
  }));
}

// The user's health and Activity Log from the facts.
function activityOf(facts: ActivityFacts): Activity {
  const { now, timeZone } = facts;
  const { entries, fight, result } = replay(facts);
  const slayings = entries.filter((entry) => entry.kind === "slaying");
  const experienceNow = experienceOf(
    { ...facts.counts, slaying: slayings.length },
    slayings.reduce((sum, entry) => sum + entry.experience, 0),
  );
  const today = localDate(now, timeZone);
  const byDay = new Map<LocalDate, ActivityEntry[]>([[today, []]]);
  const healthAfter = new Map<LocalDate, number>();
  let health = MAX_HEALTH;
  for (const entry of entries) {
    health = clampHealth(health + entry.health);
    const day = dayOf(entry, timeZone);
    byDay.set(day, [...(byDay.get(day) ?? []), entry]);
    healthAfter.set(day, health);
  }
  const dates = [...byDay.keys()].toSorted().toReversed();
  // Walking back from now: each day ends where the next began.
  const days: ActivityDay[] = [];
  let { experience } = experienceNow;
  let healthEnd = health;
  for (const date of dates) {
    const dayEntries = byDay.get(date) ?? [];
    const gained = dayEntries.reduce((sum, each) => sum + each.experience, 0);
    const end = { health: healthEnd, experience };
    const before = dates.find((each) => each < date);
    let healthStart = MAX_HEALTH;
    if (before !== undefined) {
      healthStart = healthAfter.get(before) ?? MAX_HEALTH;
    }
    experience -= gained;
    days.push({
      date,
      entries: dayEntries,
      start: { health: healthStart, experience },
      end,
    });
    healthEnd = healthStart;
  }
  return {
    health,
    timeZone,
    today,
    todayBegan: startOfDate(today, timeZone),
    days,
    atStake: atStakeTonight(facts.tasks, now, fight),
    experience: experienceNow,
    fight,
    result,
    recurringTasks: facts.tasks.length,
  };
}

// The names of the tasks some entries name, each once, in order.
function taskNames(entries: readonly ActivityEntry[]): readonly string[] {
  const names = entries.flatMap((entry) => {
    if (entry.kind === "missing") {
      return entry.tasks;
    }
    if (entry.kind === "checking-off" && entry.task !== undefined) {
      return [entry.task];
    }
    return [];
  });
  return [...new Set(names)];
}

// Today's damage, from periods that ended since today began, and today's
// healing, from check-offs that count today: those made today for today's
// periods.
function todayTotals(activity: Activity): TodayTotals {
  const began = activity.todayBegan.getTime();
  const recent = activity.days
    .filter((day) => day.date >= addDays(activity.today, -1))
    .flatMap((day) => day.entries)
    .filter((entry) => entry.at.getTime() >= began);
  const damage = recent.filter((entry) => entry.kind === "missing");
  const healing = recent.filter((entry) => entry.health > 0);
  return {
    damage: {
      amount: damage.reduce((sum, each) => sum - each.health, 0),
      tasks: taskNames(damage),
      monsters: [...new Set(damage.map(({ monster }) => monster.name))],
    },
    healing: {
      amount: healing.reduce((sum, each) => sum + each.health, 0),
      tasks: taskNames(healing),
    },
  };
}

export type {
  Activity,
  ActivityDay,
  ActivityEntry,
  ActivityFacts,
  AtStake,
  QuestRef,
  RecordedEvent,
  Standing,
  TodayTotals,
  WatchedTask,
};
export { activityOf, HEALING, MAX_HEALTH, todayTotals };
