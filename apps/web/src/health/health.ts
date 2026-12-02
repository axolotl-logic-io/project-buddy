// A user's health and their Activity Log. Health runs from 0 to
// MAX_HEALTH and starts full when the user's health began. Damage lowers it:
// MISS_DAMAGE for each period of a recurring task, the day, week or month
// by its cadence, that ended with no check-off for it. Healing raises it:
// checking off a task heals the user who did it by HEALING. Health never
// leaves 0 to MAX_HEALTH, so healing at full health is lost.
//
// Like a streak (src/streaks/streaks.ts), health is worked out from what
// is stored on every read: nothing runs at midnight. So a check-off made
// after its period ended counts as made in it: the period was never
// missed, and the check-off heals at the end of the period, before the
// midnight that ended it, as if it had been made then. This module imports
// nothing from the server.
import type { Event } from "@/experience/experience.ts";
import { EVENT_KIND_WEIGHTS } from "@/experience/experience.ts";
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
const MISS_DAMAGE = 2;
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
  readonly id?: string;
  readonly event: Event;
  readonly gainedAt: Date;
  readonly recordedAt: Date;
  readonly timeZone: string;
  readonly quest: QuestRef | undefined;
  readonly subject: string | undefined;
  readonly list: string | undefined;
  readonly cadence: Cadence | undefined;
}

// A recurring task that can damage the user: one in an Active quest open
// to them. Periods that end by watchedFrom, when their health began or they
// joined the quest, do them no damage. done says whether it is checked off
// in its current period. checkOffs holds when each of its check-offs
// counts, a moment in the period it is for.
interface WatchedTask {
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
  readonly experience: number;
  readonly events: readonly RecordedEvent[];
  readonly tasks: readonly WatchedTask[];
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
        readonly eventId: string | undefined;
        readonly quest: QuestRef | undefined;
      }
    | {
        readonly kind: "missing";
        readonly quest: QuestRef;
        readonly tasks: readonly string[];
        readonly cadence: Cadence;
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
  readonly quest: QuestRef;
  readonly tasks: readonly string[];
  readonly health: number;
}

// The user's health now and their Activity Log: today, which began at
// todayBegan, first, always, then each earlier day with an entry, back to
// when their health began. Its days are in the user's time zone.
interface Activity {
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
// midnight that ended it, unless that is before the user's health began.
// Every other event counts when it was made.
function countedAt(event: RecordedEvent, since: Date): Date {
  const { cadence, timeZone } = event;
  if (event.event !== "checking-off" || cadence === undefined) {
    return event.recordedAt;
  }
  const period = periodOf(localDate(event.gainedAt, timeZone), cadence);
  const end = startOfDate(addPeriods(period, cadence, 1), timeZone);
  const last = new Date(end.getTime() - 1);
  if (event.recordedAt < end || last < since) {
    return event.recordedAt;
  }
  return last;
}

// The entry an event makes, at the moment it counts. timeZone is the
// user's, whose dates the log reads in.
function eventEntry(
  event: RecordedEvent,
  { since, timeZone }: { readonly since: Date; readonly timeZone: string },
): ActivityEntry {
  const at = countedAt(event, since);
  const experience = EVENT_KIND_WEIGHTS[event.event];
  if (event.event === "checking-off") {
    let madeOn: LocalDate | undefined;
    if (at < event.recordedAt) {
      madeOn = localDate(event.recordedAt, timeZone);
    }
    return {
      kind: "checking-off",
      at,
      health: HEALING,
      experience,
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
function missedPeriodEnds(task: WatchedTask, now: Date): readonly Date[] {
  const { cadence, timeZone } = task;
  const added = periodOf(localDate(task.createdAt, timeZone), cadence);
  const watched = periodOf(localDate(task.watchedFrom, timeZone), cadence);
  const current = periodOf(localDate(now, timeZone), cadence);
  const ends: Date[] = [];
  let period = added;
  if (watched > period) {
    period = watched;
  }
  while (period < current) {
    const next = addPeriods(period, cadence, 1);
    const end = startOfDate(next, timeZone);
    const counted = period;
    const done = task.checkOffs.some(
      (each) => periodOf(localDate(each, timeZone), cadence) === counted,
    );
    if (!done && end > task.watchedFrom) {
      ends.push(end);
    }
    period = next;
  }
  return ends;
}

// The damage entries: one for each quest and moment some of its tasks'
// periods ended missed, naming those tasks in list order.
function damageEntries(
  tasks: readonly WatchedTask[],
  now: Date,
): readonly ActivityEntry[] {
  const grouped = new Map<
    string,
    { quest: QuestRef; at: Date; cadence: Cadence; tasks: string[] }
  >();
  for (const task of tasks) {
    for (const end of missedPeriodEnds(task, now)) {
      const key = `${task.quest.id} ${end.getTime()}`;
      const group = grouped.get(key) ?? {
        quest: task.quest,
        at: end,
        cadence: task.cadence,
        tasks: [],
      };
      group.tasks.push(task.text);
      grouped.set(key, group);
    }
  }
  return [...grouped.values()].map((group) => ({
    kind: "missing",
    at: group.at,
    health: -MISS_DAMAGE * group.tasks.length,
    experience: 0,
    quest: group.quest,
    tasks: group.tasks,
    cadence: group.cadence,
  }));
}

// The day of the log an entry belongs to. Damage lands at the midnight that
// ends its period, so it closes the day before.
function dayOf(entry: ActivityEntry, timeZone: string): LocalDate {
  if (entry.kind === "missing") {
    return localDate(new Date(entry.at.getTime() - 1), timeZone);
  }
  return localDate(entry.at, timeZone);
}

// Entries oldest first; damage before an event at the same moment.
function byTime(a: ActivityEntry, b: ActivityEntry): number {
  const apart = a.at.getTime() - b.at.getTime();
  if (apart !== 0) {
    return apart;
  }
  return Number(b.kind === "missing") - Number(a.kind === "missing");
}

// The damage due at the coming midnight, by quest: each watched task not
// checked off whose current period ends at its quest's next midnight.
function atStakeTonight(
  tasks: readonly WatchedTask[],
  now: Date,
): readonly AtStake[] {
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
    health: -MISS_DAMAGE * due.length,
  }));
}

// The user's health and Activity Log from the facts.
function activityOf(facts: ActivityFacts): Activity {
  const { now, since, timeZone } = facts;
  const entries = [
    ...facts.events
      .filter((event) => event.recordedAt >= since && event.recordedAt <= now)
      .map((event) => eventEntry(event, { since, timeZone })),
    ...damageEntries(facts.tasks, now),
  ].toSorted(byTime);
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
  let { experience } = facts;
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
    atStake: atStakeTonight(facts.tasks, now),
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
export { activityOf, HEALING, MAX_HEALTH, MISS_DAMAGE, todayTotals };
