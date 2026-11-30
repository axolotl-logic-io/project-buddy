// Health and the Activity Log: the damage missed periods do, the healing
// check-offs give, the days the log keeps, Home's totals for today, and the
// rows, filters and pages of the log.

import { describe, expect, test } from "vitest";
import { DAYS_PER_PAGE, type LogRow, logPage } from "@/health/activity-log.ts";
import {
  type ActivityFacts,
  activityOf,
  HEALING,
  MAX_HEALTH,
  MISS_DAMAGE,
  type QuestRef,
  type RecordedEvent,
  todayTotals,
  type WatchedTask,
} from "@/health/health.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";

const LIFE: QuestRef = {
  id: questIdFixture("162f94f7-e88c-4978-bd9d-77d5703b3255"),
  name: "Life",
};
const SPANISH: QuestRef = {
  id: questIdFixture("2a3b4c5d-6e7f-4a8b-9c0d-1e2f3a4b5c6d"),
  name: "Learn Spanish",
};

const NOW = new Date("2026-11-28T15:00:00Z");
const SINCE = new Date("2026-11-26T00:00:00Z");
// More days of check-offs than a page of the log shows.
const LONG_RUN = 10;

function event(
  kind: RecordedEvent["event"],
  recordedAt: string,
  rest: Partial<RecordedEvent> = {},
): RecordedEvent {
  const at = new Date(recordedAt);
  return {
    event: kind,
    gainedAt: at,
    recordedAt: at,
    timeZone: "UTC",
    quest: LIFE,
    subject: undefined,
    list: undefined,
    cadence: undefined,
    ...rest,
  };
}

function checkOff(
  task: string,
  recordedAt: string,
  gainedAt = recordedAt,
): RecordedEvent {
  return event("checking-off", recordedAt, {
    gainedAt: new Date(gainedAt),
    subject: task,
    cadence: "daily",
  });
}

function daily(text: string, rest: Partial<WatchedTask> = {}): WatchedTask {
  return {
    quest: LIFE,
    text,
    cadence: "daily",
    createdAt: new Date("2026-11-01T09:00:00Z"),
    timeZone: "UTC",
    watchedFrom: SINCE,
    done: false,
    checkOffs: [],
    ...rest,
  };
}

// A weekly task watched since Monday 9 November, checked off at checkOffs.
function weekly(checkOffs: readonly Date[]): WatchedTask {
  return daily("Water plants", {
    cadence: "weekly",
    watchedFrom: new Date("2026-11-09T00:00:00Z"),
    checkOffs,
  });
}

function facts(rest: Partial<ActivityFacts> = {}): ActivityFacts {
  return {
    now: NOW,
    since: SINCE,
    timeZone: "UTC",
    experience: 0,
    events: [],
    tasks: [],
    ...rest,
  };
}

function kinds(rows: readonly LogRow[]): readonly string[] {
  return rows.map((row) => {
    if (row.kind === "entry") {
      return row.entry.kind;
    }
    return row.kind;
  });
}

describe("activityOf", () => {
  test("starts full, with today first even when nothing happened", () => {
    const activity = activityOf(facts());
    expect(activity.health).toBe(MAX_HEALTH);
    expect(activity.today).toBe("2026-11-28");
    expect(activity.todayBegan).toEqual(new Date("2026-11-28T00:00:00Z"));
    expect(activity.days.map((day) => day.date)).toEqual(["2026-11-28"]);
  });

  test("damages each missed period at the midnight that ends it, on the day before", () => {
    const activity = activityOf(
      facts({ tasks: [daily("Floss"), daily("Stretch")] }),
    );
    expect(activity.health).toBe(MAX_HEALTH - 2 * 2 * MISS_DAMAGE);
    expect(activity.days.map((day) => day.date)).toEqual([
      "2026-11-28",
      "2026-11-27",
      "2026-11-26",
    ]);
    const [missed] = activity.days[1]?.entries ?? [];
    expect(missed).toMatchObject({
      kind: "missing",
      at: new Date("2026-11-28T00:00:00Z"),
      health: -2 * MISS_DAMAGE,
      tasks: ["Floss", "Stretch"],
      quest: LIFE,
    });
  });

  test("does no damage for a period checked off before it ended", () => {
    const activity = activityOf(
      facts({
        tasks: [
          daily("Floss", {
            checkOffs: [new Date("2026-11-26T20:00:00Z")],
          }),
        ],
      }),
    );
    expect(activity.health).toBe(MAX_HEALTH - MISS_DAMAGE);
  });

  // The check-offs below are made today; each counts for an earlier day.
  test("does no damage for a period checked off after it ended, however long after", () => {
    const activity = activityOf(
      facts({
        tasks: [
          daily("Floss", {
            checkOffs: [new Date("2026-11-26T12:00:00Z")],
          }),
          daily("Stretch", {
            checkOffs: [new Date("2026-11-27T12:00:00Z")],
          }),
        ],
        events: [
          checkOff("Floss", "2026-11-28T09:00:00Z", "2026-11-26T12:00:00Z"),
          checkOff("Stretch", "2026-11-28T09:05:00Z", "2026-11-27T12:00:00Z"),
        ],
      }),
    );
    const missedTasks = activity.days.flatMap((day) =>
      day.entries.flatMap((entry) => {
        if (entry.kind === "missing") {
          return [...entry.tasks];
        }
        return [];
      }),
    );
    // Floss missed the 27th and Stretch the 26th; the days checked off late
    // did no damage.
    expect(missedTasks).toEqual(["Floss", "Stretch"]);
    expect(todayTotals(activity).damage).toEqual({
      amount: MISS_DAMAGE,
      tasks: ["Floss"],
    });
    // Health and each day's start and end read as if those days were done.
    expect(activity.health).toBe(MAX_HEALTH - MISS_DAMAGE);
    const [today, yesterday, first] = activity.days;
    expect(first?.end.health).toBe(MAX_HEALTH - MISS_DAMAGE);
    expect(yesterday?.end.health).toBe(MAX_HEALTH - 2 * MISS_DAMAGE);
    expect(today?.end.health).toBe(MAX_HEALTH - 2 * MISS_DAMAGE + 2 * HEALING);
  });

  test("does no damage for a weekly task checked off for its week after the week ended", () => {
    const missedWeek = activityOf(
      facts({ since: new Date("2026-11-09T00:00:00Z"), tasks: [weekly([])] }),
    );
    const caughtUp = activityOf(
      facts({
        since: new Date("2026-11-09T00:00:00Z"),
        tasks: [weekly([new Date("2026-11-10T12:00:00Z")])],
      }),
    );
    expect(caughtUp.health - missedWeek.health).toBe(MISS_DAMAGE);
  });

  test("does no damage for periods that ended before the user watched the task", () => {
    const activity = activityOf(
      facts({
        tasks: [
          daily("Floss", { watchedFrom: new Date("2026-11-27T10:00:00Z") }),
        ],
      }),
    );
    expect(activity.health).toBe(MAX_HEALTH - MISS_DAMAGE);
  });

  test("heals the same for a check-off in its own period as for an earlier one, never past full", () => {
    const activity = activityOf(
      facts({
        tasks: [daily("Floss"), daily("Stretch")],
        events: [
          checkOff("Brush teeth", "2026-11-28T07:42:00Z"),
          checkOff("Journal", "2026-11-28T09:05:00Z", "2026-11-26T12:00:00Z"),
          checkOff("Brush teeth", "2026-11-26T07:00:00Z"),
        ],
      }),
    );
    const today = activity.days[0]?.entries ?? [];
    expect(today.map((entry) => entry.health)).toEqual([HEALING, HEALING]);
    expect(today[1]).toMatchObject({ lateFor: "2026-11-26" });
    // The check-off at full health heals nothing.
    expect(activity.health).toBe(
      MAX_HEALTH - 2 * 2 * MISS_DAMAGE + 2 * HEALING,
    );
  });

  test("leaves out events from before the user's health began", () => {
    const activity = activityOf(
      facts({ events: [checkOff("Floss", "2026-11-25T08:00:00Z")] }),
    );
    expect(activity.days).toHaveLength(1);
  });

  test("starts each day where the one before ended and walks experience back from now", () => {
    const activity = activityOf(
      facts({
        experience: 20,
        tasks: [daily("Floss")],
        events: [
          event("completing-quests", "2026-11-27T11:48:00Z"),
          checkOff("Brush teeth", "2026-11-28T07:42:00Z"),
        ],
      }),
    );
    const [today, yesterday, first] = activity.days;
    expect(today?.end).toEqual({ health: activity.health, experience: 20 });
    expect(today?.start).toEqual(yesterday?.end);
    expect(yesterday?.start).toEqual(first?.end);
    expect(first?.start).toEqual({ health: MAX_HEALTH, experience: 8 });
  });

  test("puts at stake tonight each daily task not yet checked off, by quest", () => {
    const activity = activityOf(
      facts({
        tasks: [
          daily("Floss"),
          daily("Stretch", { done: true }),
          daily("Repaso", { quest: SPANISH }),
          daily("Water plants", { cadence: "weekly" }),
        ],
      }),
    );
    expect(activity.atStake).toEqual([
      { quest: LIFE, tasks: ["Floss"], health: -MISS_DAMAGE },
      { quest: SPANISH, tasks: ["Repaso"], health: -MISS_DAMAGE },
    ]);
  });
});

describe("todayTotals", () => {
  test("gives last midnight's damage and today's healing, naming their tasks", () => {
    const activity = activityOf(
      facts({
        tasks: [daily("Floss"), daily("Stretch")],
        events: [
          checkOff("Brush teeth", "2026-11-27T07:30:00Z"),
          checkOff("Brush teeth", "2026-11-28T07:42:00Z"),
          checkOff("Journal", "2026-11-28T09:05:00Z", "2026-11-26T12:00:00Z"),
        ],
      }),
    );
    expect(todayTotals(activity)).toEqual({
      damage: { amount: 2 * MISS_DAMAGE, tasks: ["Floss", "Stretch"] },
      healing: {
        amount: 2 * HEALING,
        tasks: ["Brush teeth", "Journal"],
      },
    });
  });

  test("gives nothing on a quiet day", () => {
    expect(todayTotals(activityOf(facts()))).toEqual({
      damage: { amount: 0, tasks: [] },
      healing: { amount: 0, tasks: [] },
    });
  });
});

describe("logPage", () => {
  const activity = activityOf(
    facts({
      // 58 experience is circle 5; the check-off this morning reaches 6.
      experience: 78,
      tasks: [daily("Floss")],
      events: [
        checkOff("Brush teeth", "2026-11-27T07:30:00Z"),
        event("completing-quests", "2026-11-27T11:48:00Z"),
        event("adding", "2026-11-27T12:02:00Z", {
          quest: SPANISH,
          subject: "la cosecha",
          list: "Vocabulary",
        }),
        event("adding", "2026-11-27T12:03:00Z", {
          quest: SPANISH,
          subject: undefined,
          list: "Vocabulary",
        }),
        event("adding", "2026-11-27T12:04:00Z", {
          quest: SPANISH,
          subject: "hola",
          list: "Phrases",
        }),
        checkOff("Brush teeth", "2026-11-28T07:42:00Z"),
        checkOff("Journal", "2026-11-28T09:05:00Z"),
      ],
    }),
  );

  test("shows every entry, joining additions to one list in a row and marking a new circle", () => {
    const { days, earlier } = logPage(activity, "everything", undefined);
    expect(earlier).toBeUndefined();
    expect(days.map((day) => kinds(day.rows))).toEqual([
      ["checking-off", "circle", "checking-off"],
      ["checking-off", "completing-quests", "added", "added", "missing"],
      ["missing"],
    ]);
    const added = days[1]?.rows[2];
    expect(added).toEqual({
      kind: "added",
      at: new Date("2026-11-27T12:02:00Z"),
      quest: SPANISH,
      list: "Vocabulary",
      items: ["la cosecha"],
      count: 2,
      experience: 2,
    });
    expect(days[0]?.rows[1]).toEqual({
      kind: "circle",
      at: new Date("2026-11-28T07:42:00Z"),
      circle: 6,
      title: "Initiate",
    });
  });

  test("shows only what changed health under the health filter, without circles", () => {
    const { days } = logPage(activity, "health", undefined);
    expect(days.map((day) => kinds(day.rows))).toEqual([
      ["checking-off", "checking-off"],
      ["checking-off", "missing"],
      ["missing"],
    ]);
  });

  test("leaves out days without experience under the experience filter, but keeps today", () => {
    const quiet = activityOf(facts({ tasks: [daily("Floss")] }));
    const { days } = logPage(quiet, "experience", undefined);
    expect(days.map((day) => day.date)).toEqual(["2026-11-28"]);
    expect(days[0]?.rows).toEqual([]);
  });

  test("pages a week at a time, reading earlier days before a date", () => {
    const long = activityOf(
      facts({
        since: new Date("2026-11-01T00:00:00Z"),
        events: Array.from({ length: LONG_RUN }, (_, index) =>
          checkOff("Floss", `2026-11-${String(10 + index)}T08:00:00Z`),
        ),
      }),
    );
    const first = logPage(long, "everything", undefined);
    expect(first.days).toHaveLength(DAYS_PER_PAGE);
    expect(first.days[0]?.date).toBe("2026-11-28");
    expect(first.earlier).toBe("2026-11-14");
    const next = logPage(long, "everything", first.earlier);
    expect(next.days.map((day) => day.date)).toEqual([
      "2026-11-13",
      "2026-11-12",
      "2026-11-11",
      "2026-11-10",
    ]);
    expect(next.earlier).toBeUndefined();
  });
});
