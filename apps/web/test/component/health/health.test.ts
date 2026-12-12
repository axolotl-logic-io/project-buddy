// Health and the Activity Log: the damage missed periods do, the healing
// check-offs give, the days the log keeps, Home's totals for today, and the
// rows, filters and pages of the log.

import { describe, expect, test } from "vitest";
import { EVENT_KIND_WEIGHTS, NO_EVENTS } from "@/experience/experience.ts";
import { fightView } from "@/fights/fight-view.ts";
import { DAYS_PER_PAGE, type LogRow, logPage } from "@/health/activity-log.ts";
import {
  type Activity,
  type EssayWords,
  HEALING,
  MAX_HEALTH,
  type QuestRef,
  type RecordedEvent,
  type WatchedTask,
} from "@/health/health.ts";
import {
  BURNOUT_WISP,
  type FixtureActivityFacts,
  fixtureActivity,
  fixtureFight,
  fixtureMonster,
  SNOOZE_IMP,
} from "../../support/fights-test-kit.ts";
import { listIdFixture, questIdFixture } from "../../support/id-fixtures.ts";

const LIFE: QuestRef = {
  id: questIdFixture("162f94f7-e88c-4978-bd9d-77d5703b3255"),
  name: "Life",
};
const SPANISH: QuestRef = {
  id: questIdFixture("2a3b4c5d-6e7f-4a8b-9c0d-1e2f3a4b5c6d"),
  name: "Learn Spanish",
};

const NOW = new Date("2026-11-28T15:00:00Z");
const NOW_START = new Date("2026-11-28T00:00:00Z");
const SINCE = new Date("2026-11-26T00:00:00Z");
// More days of check-offs than a page of the log shows.
const LONG_RUN = 10;
// Issue #1296's Background: health before and after yesterday's damage.
const WORN = 70;
const WORN_AND_MISSED: number = WORN - SNOOZE_IMP.missedRecurring;
const CHECK_OFF_EXPERIENCE: number = EVENT_KIND_WEIGHTS["checking-off"];
const BANK = "Call the bank";

function event(
  kind: RecordedEvent["event"],
  recordedAt: string,
  rest: Partial<RecordedEvent> = {},
): RecordedEvent {
  const at = new Date(recordedAt);
  return {
    event: kind,
    id: recordedAt,
    taskKey: rest.subject ?? "",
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

// The task list the tests' tasks are in.
const HABITS = listIdFixture();

function daily(text: string, rest: Partial<WatchedTask> = {}): WatchedTask {
  return {
    key: text,
    quest: LIFE,
    list: HABITS,
    text,
    cadence: "daily",
    recurringSince: undefined,
    createdAt: new Date("2026-11-01T09:00:00Z"),
    timeZone: "UTC",
    watchedFrom: SINCE,
    done: false,
    checkOffs: [],
    ...rest,
  };
}

// A daily task in another quest, whose owner's time zone the tests set.
const SPANISH_DAILY: WatchedTask = daily("Conjugate", { quest: SPANISH });

// A weekly task watched since Monday 9 November, checked off at checkOffs.
function weekly(checkOffs: readonly Date[]): WatchedTask {
  return daily("Water plants", {
    cadence: "weekly",
    watchedFrom: new Date("2026-11-09T00:00:00Z"),
    checkOffs,
  });
}

function facts(rest: Partial<FixtureActivityFacts> = {}): FixtureActivityFacts {
  let fights: FixtureActivityFacts["fights"] = [];
  if ((rest.tasks?.length ?? 0) > 0) {
    fights = [fixtureFight(rest.since ?? SINCE)];
  }
  return {
    now: NOW,
    since: SINCE,
    timeZone: "UTC",
    counts: {
      ...NO_EVENTS,
      adding: (rest.events ?? []).reduce(
        (sum, each) => sum + EVENT_KIND_WEIGHTS[each.event],
        0,
      ),
    },
    events: [],
    tasks: [],
    fights,
    ...rest,
  };
}

// The tasks the log lists as missed on a day.
function missedOn(activity: Activity, date: string): readonly string[] {
  const day = activity.days.find((each) => each.date === date);
  return (day?.entries ?? []).flatMap((entry) => {
    if (entry.kind === "missing") {
      return entry.tasks;
    }
    return [];
  });
}

function kinds(rows: readonly LogRow[]): readonly string[] {
  return rows.map((row) => {
    if (row.kind === "entry") {
      return row.entry.kind;
    }
    return row.kind;
  });
}

describe("activity replay", () => {
  test("groups damage on the user's day across quest time zones", () => {
    const activity = fixtureActivity(
      facts({
        now: new Date("2026-11-28T20:00:00Z"),
        tasks: [daily("Floss"), { ...SPANISH_DAILY, timeZone: "Asia/Tokyo" }],
      }),
    );

    expect(missedOn(activity, "2026-11-28")).toStrictEqual(["Conjugate"]);
    expect(missedOn(activity, "2026-11-27")).toContain("Floss");
  });

  test("starts full, with today first even when nothing happened", () => {
    const activity = fixtureActivity(facts());

    expect(activity.health).toBe(MAX_HEALTH);
    expect(activity.today).toBe("2026-11-28");
    expect(activity.days.map((day) => day.date)).toStrictEqual(["2026-11-28"]);
  });

  test("damages each missed period at the midnight that ends it, on the day before", () => {
    const activity = fixtureActivity(
      facts({ tasks: [daily("Floss"), daily("Stretch")] }),
    );

    expect(activity.health).toBe(
      MAX_HEALTH - 2 * 2 * SNOOZE_IMP.missedRecurring,
    );
    expect(activity.days.map((day) => day.date)).toStrictEqual([
      "2026-11-28",
      "2026-11-27",
      "2026-11-26",
    ]);

    const [missed] = activity.days[1]?.entries ?? [];

    expect(missed).toMatchObject({
      kind: "missing",
      at: new Date("2026-11-28T00:00:00Z"),
      health: -2 * SNOOZE_IMP.missedRecurring,
      tasks: ["Floss", "Stretch"],
      quest: LIFE,
    });
  });

  test("does no damage for a period checked off before it ended", () => {
    const activity = fixtureActivity(
      facts({
        tasks: [
          daily("Floss", {
            checkOffs: [new Date("2026-11-26T20:00:00Z")],
          }),
        ],
      }),
    );

    expect(activity.health).toBe(MAX_HEALTH - SNOOZE_IMP.missedRecurring);
  });

  // The check-offs below are made today; each counts for an earlier day.
  test("does no damage for a period checked off after it ended, however long after", () => {
    const activity = fixtureActivity(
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
    expect(missedTasks).toStrictEqual(["Floss", "Stretch"]);

    // The missed periods replay on their original days. The two
    // check-offs heal when the user makes them today.
    const [today, yesterday, first] = activity.days;

    expect(first?.end.health).toBe(MAX_HEALTH - SNOOZE_IMP.missedRecurring);
    expect(yesterday?.end.health).toBe(
      MAX_HEALTH - 2 * SNOOZE_IMP.missedRecurring,
    );
    expect(today?.end.health).toBe(
      MAX_HEALTH - 2 * SNOOZE_IMP.missedRecurring + 2 * HEALING,
    );
  });

  // The Background of issue #1296: a daily task, Stretch, added on the 27th
  // and missed that day, and a user worn down to 80 by other damage.
  describe("a check-off made after its period ended", () => {
    const stretch = daily("Stretch", {
      createdAt: new Date("2026-11-27T08:00:00Z"),
    });
    // Ten periods of an old task, missed on the 18th to the 27th, cost the
    // other 30.
    const worn = daily("Floss", {
      watchedFrom: new Date("2026-11-18T00:00:00Z"),
    });
    const background = {
      since: new Date("2026-11-18T00:00:00Z"),
    };
    const lateStretch = checkOff(
      "Stretch",
      "2026-11-28T09:00:00Z",
      "2026-11-27T12:00:00Z",
    );
    const missedYesterday = fixtureActivity(
      facts({ ...background, tasks: [worn, stretch] }),
    );
    const checkedOff = fixtureActivity(
      facts({
        ...background,
        tasks: [
          worn,
          { ...stretch, checkOffs: [new Date("2026-11-27T12:00:00Z")] },
        ],
        events: [lateStretch],
      }),
    );

    test("undoes its period's damage and hits the monster", () => {
      expect(missedYesterday.health).toBe(WORN_AND_MISSED);
      expect(checkedOff.health).toBe(WORN + HEALING);
      expect(checkedOff.fight?.hitPointsLeft).toBe(SNOOZE_IMP.hitPoints - 1);
    });

    test("sits at the end of the day it was for, before that midnight, and says the day it was made", () => {
      const [today, yesterday] = checkedOff.days;

      expect(today?.entries).toStrictEqual([
        expect.objectContaining({
          kind: "healing",
          at: new Date("2026-11-28T09:00:00Z"),
          task: "Stretch",
          health: HEALING,
          experience: 0,
        }),
      ]);
      expect(yesterday?.entries).toStrictEqual([
        expect.objectContaining({
          kind: "checking-off",
          task: "Stretch",
          at: new Date("2026-11-27T23:59:59.999Z"),
          health: 0,
          experience: CHECK_OFF_EXPERIENCE,
          madeOn: "2026-11-28",
        }),
        expect.objectContaining({ kind: "missing", tasks: ["Floss"] }),
      ]);
      expect(yesterday?.start.experience).toBe(0);
      expect(yesterday?.end.experience).toBe(CHECK_OFF_EXPERIENCE);
    });

    test("for a week sits at the end of that week, on its Sunday", () => {
      const activity = fixtureActivity(
        facts({
          since: new Date("2026-11-09T00:00:00Z"),
          tasks: [weekly([new Date("2026-11-10T12:00:00Z")])],
          events: [
            {
              ...checkOff(
                "Water plants",
                "2026-11-18T09:00:00Z",
                "2026-11-10T12:00:00Z",
              ),
              cadence: "weekly",
            },
          ],
        }),
      );
      const sunday = activity.days.find((day) => day.date === "2026-11-15");

      expect(sunday?.entries).toStrictEqual([
        expect.objectContaining({
          kind: "checking-off",
          at: new Date("2026-11-15T23:59:59.999Z"),
          madeOn: "2026-11-18",
        }),
      ]);
    });

    test("for a period that ended before the user's health began stays on the day it was made", () => {
      const activity = fixtureActivity(
        facts({
          events: [
            checkOff("Floss", "2026-11-27T09:00:00Z", "2026-11-24T12:00:00Z"),
          ],
        }),
      );

      expect(activity.days[1]?.entries).toStrictEqual([
        expect.objectContaining({
          at: new Date("2026-11-27T09:00:00Z"),
          madeOn: undefined,
        }),
      ]);
    });
  });

  test("does no damage for a weekly task checked off for its week after the week ended", () => {
    const missedWeek = fixtureActivity(
      facts({ since: new Date("2026-11-09T00:00:00Z"), tasks: [weekly([])] }),
    );
    const caughtUp = fixtureActivity(
      facts({
        since: new Date("2026-11-09T00:00:00Z"),
        tasks: [weekly([new Date("2026-11-10T12:00:00Z")])],
      }),
    );

    expect(caughtUp.health - missedWeek.health).toBe(
      SNOOZE_IMP.missedRecurring,
    );
  });

  test("does no damage for periods that ended before the user watched the task", () => {
    const activity = fixtureActivity(
      facts({
        tasks: [
          daily("Floss", { watchedFrom: new Date("2026-11-27T10:00:00Z") }),
        ],
      }),
    );

    expect(activity.health).toBe(MAX_HEALTH - SNOOZE_IMP.missedRecurring);
  });

  test("a one-off check-off earns no healing against an immune monster", () => {
    const missed = 3;
    const damage = 4;
    const monster = fixtureMonster("ghoul");
    const activity = fixtureActivity(
      facts({
        fights: [{ ...fixtureFight(SINCE), monster }],
        tasks: [
          daily("Floss", { checkOffs: [new Date("2026-11-26T10:00:00Z")] }),
          daily("Stretch"),
          daily(BANK, { cadence: undefined, done: true }),
        ],
        events: [
          checkOff("Floss", "2026-11-26T10:00:00Z"),
          checkOff("Stretch", "2026-11-28T07:42:00Z"),
          event("checking-off", "2026-11-28T09:00:00Z", { subject: BANK }),
        ],
      }),
    );

    expect(activity.health).toBe(
      MAX_HEALTH - missed * monster.missedRecurring + HEALING,
    );
    expect(activity.fight?.hitPointsLeft).toBe(monster.hitPoints - damage);
  });

  test("unchecking a recurring task takes back its hit and healing", () => {
    const tasks = [daily("Stretch")];
    const checked = fixtureActivity(
      facts({ tasks, events: [checkOff("Stretch", "2026-11-28T09:00:00Z")] }),
    );
    const unchecked = fixtureActivity(facts({ tasks }));

    expect(checked.fight?.hitPointsLeft).toBe(SNOOZE_IMP.hitPoints - 1);
    expect(unchecked.fight?.hitPointsLeft).toBe(SNOOZE_IMP.hitPoints);
    expect(unchecked.health).toBe(checked.health - HEALING);
  });

  test("check-offs before the deadline can slay a timed monster", () => {
    const deadline = new Date("2026-11-28T10:00:00Z");
    const fight = { ...fixtureFight(SINCE), monster: BURNOUT_WISP, deadline };
    const tasks = Array.from({ length: BURNOUT_WISP.hitPoints }, (_, index) =>
      daily(`Errand ${index + 1}`, { cadence: undefined }),
    );
    const events = tasks.map(({ text }, index) =>
      event(
        "checking-off",
        new Date(deadline.getTime() - index - 1).toISOString(),
        { subject: text },
      ),
    );
    const slain = fixtureActivity(facts({ tasks, events, fights: [fight] }));
    const late = fixtureActivity(
      facts({
        tasks,
        fights: [fight],
        events: [
          ...events.slice(1),
          event("checking-off", deadline.toISOString(), {
            subject: tasks[0]?.text,
          }),
        ],
      }),
    );
    const unchecked = fixtureActivity(
      facts({ tasks, events: events.slice(1), fights: [fight] }),
    );

    expect(slain.fightResult?.outcome).toBe("slaying");
    expect(late.fightResult?.outcome).toBe("expired");
    expect(unchecked.fightResult?.outcome).toBe("expired");
    expect(late.days[0]?.entries).toContainEqual(
      expect.objectContaining({ kind: "expired", at: deadline, experience: 0 }),
    );
  });

  test("expiration stops damage and a late check-off can heal without hitting", () => {
    const deadline = new Date("2026-11-27T10:00:00Z");
    const activity = fixtureActivity(
      facts({
        tasks: [
          daily("Floss"),
          daily("Stretch", { checkOffs: [new Date("2026-11-26T12:00:00Z")] }),
        ],
        fights: [{ ...fixtureFight(SINCE), monster: BURNOUT_WISP, deadline }],
        events: [
          checkOff("Stretch", "2026-11-28T09:00:00Z", "2026-11-26T12:00:00Z"),
        ],
      }),
    );

    expect(activity.fight).toBeUndefined();
    expect(activity.atStake).toStrictEqual([]);
    expect(activity.fightResult).toMatchObject({
      monster: BURNOUT_WISP,
      outcome: "expired",
      yours: "expired",
      experience: 0,
      health: -BURNOUT_WISP.bite,
    });
    expect(activity.health).toBe(MAX_HEALTH);
    expect(activity.days[2]?.entries).toContainEqual(
      expect.objectContaining({ kind: "checking-off", hits: [] }),
    );
  });

  test("unchecking a one-off task that slew the monster reopens the fight", () => {
    const subjects = Array.from(
      { length: BURNOUT_WISP.hitPoints },
      (_, index) => `Errand ${index + 1}`,
    );
    const tasks = subjects.map((text) => daily(text, { cadence: undefined }));
    const checkOffs = subjects.map((subject, index) =>
      event(
        "checking-off",
        new Date(NOW.getTime() - subjects.length + index).toISOString(),
        { subject },
      ),
    );
    const slain = fixtureActivity(
      facts({
        tasks,
        events: checkOffs,
        fights: [{ ...fixtureFight(NOW_START), monster: BURNOUT_WISP }],
      }),
    );
    const restored = fixtureActivity(
      facts({
        tasks,
        events: checkOffs.slice(0, -1),
        fights: [{ ...fixtureFight(NOW_START), monster: BURNOUT_WISP }],
      }),
    );

    expect(slain.fightResult).toMatchObject({
      monster: BURNOUT_WISP,
      outcome: "slaying",
      yours: "slaying",
      experience: BURNOUT_WISP.hitPoints,
      health: 0,
    });
    expect(slain.fight).toBeUndefined();
    expect(restored.fightResult).toBeUndefined();
    expect(restored.fight?.hitPointsLeft).toBe(1);
    expect(restored.days[0]?.entries).not.toContainEqual(
      expect.objectContaining({ kind: "slaying" }),
    );

    const card = fightView(restored);

    expect(card.result).toBeUndefined();
    expect(restored.bestiary.total).toBe(0);
    expect(restored.experience.slayingExperience).toBe(0);
  });

  test("midnight at the deadline still deals damage", () => {
    const deadline = new Date("2026-11-27T00:00:00Z");
    const fight = { ...fixtureFight(SINCE), monster: BURNOUT_WISP, deadline };
    const tasks = [daily("Stretch")];
    const before = fixtureActivity(
      facts({ now: new Date(deadline.getTime() - 1), tasks, fights: [fight] }),
    );
    const atDeadline = fixtureActivity(
      facts({ now: deadline, tasks, fights: [fight] }),
    );

    expect(before.atStake).toMatchObject([
      { kind: "bite", health: -BURNOUT_WISP.bite },
    ]);
    expect(atDeadline.health).toBe(MAX_HEALTH - BURNOUT_WISP.bite);
    expect(atDeadline.fightResult?.outcome).toBe("expired");
  });

  test("a one-off check-off before the fight cannot hit", () => {
    const activity = fixtureActivity(
      facts({
        tasks: [daily(BANK, { cadence: undefined, done: true })],
        fights: [fixtureFight(new Date("2026-11-28T10:00:00Z"))],
        events: [
          event("checking-off", "2026-11-28T09:00:00Z", { subject: BANK }),
        ],
      }),
    );

    expect(activity.fight?.hitPointsLeft).toBe(SNOOZE_IMP.hitPoints);
    expect(activity.days[0]?.entries).toContainEqual(
      expect.objectContaining({ kind: "checking-off", hits: [] }),
    );
  });

  test("a one-off check-off before joining a quest fight cannot hit", () => {
    const fight = fixtureFight(SINCE);
    const activity = fixtureActivity(
      facts({
        tasks: [daily(BANK, { cadence: undefined, done: true })],
        fights: [
          {
            ...fight,
            quest: LIFE,
            fighters: fight.fighters.map((fighter) => ({
              ...fighter,
              joinedAt: new Date("2026-11-28T10:00:00Z"),
            })),
          },
        ],
        events: [
          event("checking-off", "2026-11-28T09:00:00Z", { subject: BANK }),
        ],
      }),
    );

    expect(activity.fight?.hitPointsLeft).toBe(SNOOZE_IMP.hitPoints);
    expect(activity.days[0]?.entries).toContainEqual(
      expect.objectContaining({ kind: "checking-off", hits: [] }),
    );
  });

  test("an open one-off task costs no health through midnight", () => {
    const activity = fixtureActivity(
      facts({ tasks: [daily(BANK, { cadence: undefined })] }),
    );

    expect(activity.fight?.hitPointsLeft).toBe(SNOOZE_IMP.hitPoints);
    expect(activity.health).toBe(MAX_HEALTH);
    expect(activity.atStake).toStrictEqual([]);
  });

  test("leaves out events from before the user's health began", () => {
    const activity = fixtureActivity(
      facts({ events: [checkOff("Floss", "2026-11-25T08:00:00Z")] }),
    );

    expect(activity.days).toHaveLength(1);
  });

  test("starts each day where the one before ended and walks experience back from now", () => {
    const activity = fixtureActivity(
      facts({
        counts: {
          ...NO_EVENTS,
          adding: 8,
          "completing-quests": 1,
          "checking-off": 1,
        },
        tasks: [daily("Floss")],
        events: [
          event("completing-quests", "2026-11-27T11:48:00Z"),
          checkOff("Brush teeth", "2026-11-28T07:42:00Z"),
        ],
      }),
    );
    const [today, yesterday, first] = activity.days;

    expect(today?.end).toStrictEqual({
      health: activity.health,
      experience: 20,
    });
    expect(today?.start).toStrictEqual(yesterday?.end);
    expect(yesterday?.start).toStrictEqual(first?.end);
    expect(first?.start).toStrictEqual({ health: MAX_HEALTH, experience: 8 });
  });

  test("puts at stake tonight each daily task not yet checked off, by quest", () => {
    const activity = fixtureActivity(
      facts({
        tasks: [
          daily("Floss"),
          daily("Stretch", { done: true }),
          daily("Repaso", { quest: SPANISH }),
          daily("Water plants", { cadence: "weekly" }),
        ],
      }),
    );

    expect(activity.atStake).toStrictEqual([
      {
        kind: "missing",
        quest: LIFE,
        tasks: [{ text: "Floss", list: HABITS }],
        health: -SNOOZE_IMP.missedRecurring,
        monster: SNOOZE_IMP,
        fightId: fixtureFight(SINCE).id,
      },
      {
        kind: "missing",
        quest: SPANISH,
        tasks: [{ text: "Repaso", list: HABITS }],
        health: -SNOOZE_IMP.missedRecurring,
        monster: SNOOZE_IMP,
        fightId: fixtureFight(SINCE).id,
      },
    ]);
  });
});

describe("logPage", () => {
  const activity = fixtureActivity(
    facts({
      // 58 experience is circle 5; the check-off this morning reaches 6.
      counts: {
        ...NO_EVENTS,
        adding: 60,
        "completing-quests": 1,
        "checking-off": 3,
      },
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
    expect(days.map((day) => kinds(day.rows))).toStrictEqual([
      ["checking-off", "circle", "checking-off"],
      ["checking-off", "completing-quests", "added", "added", "missing"],
      ["fight-started", "missing"],
    ]);

    const added = days[1]?.rows[2];

    expect(added).toStrictEqual({
      kind: "added",
      at: new Date("2026-11-27T12:02:00Z"),
      quest: SPANISH,
      list: "Vocabulary",
      items: ["la cosecha"],
      count: 2,
      experience: 2,
    });
    expect(days[0]?.rows[1]).toStrictEqual({
      kind: "circle",
      at: new Date("2026-11-28T07:42:00Z"),
      circle: 6,
      title: "Initiate",
    });
  });

  test("marks a circle a late check-off reached on the day it was for", () => {
    // 75 experience is circle 6; the check-off made today for the 27th
    // reaches it.
    const late = fixtureActivity(
      facts({
        counts: { ...NO_EVENTS, adding: 72, "checking-off": 1 },
        events: [
          checkOff("Journal", "2026-11-28T09:05:00Z", "2026-11-27T12:00:00Z"),
        ],
      }),
    );
    const { days } = logPage(late, "everything", undefined);

    expect(days.map((day) => [day.date, kinds(day.rows)])).toStrictEqual([
      ["2026-11-28", []],
      ["2026-11-27", ["checking-off", "circle"]],
    ]);
    expect(days[1]?.rows[1]).toMatchObject({
      kind: "circle",
      at: new Date("2026-11-27T23:59:59.999Z"),
      circle: 6,
    });
  });

  test("shows only what changed health under the health filter, without circles", () => {
    const { days } = logPage(activity, "health", undefined);

    expect(days.map((day) => kinds(day.rows))).toStrictEqual([
      ["checking-off"],
      ["checking-off", "missing"],
      ["missing"],
    ]);
  });

  test("leaves out days without experience under the experience filter, but keeps today", () => {
    const quiet = fixtureActivity(facts({ tasks: [daily("Floss")] }));
    const { days } = logPage(quiet, "experience", undefined);

    expect(days.map((day) => day.date)).toStrictEqual(["2026-11-28"]);
    expect(days[0]?.rows).toStrictEqual([]);
  });

  test("pages a week at a time, reading earlier days before a date", () => {
    const long = fixtureActivity(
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

    expect(next.days.map((day) => day.date)).toStrictEqual([
      "2026-11-13",
      "2026-11-12",
      "2026-11-11",
      "2026-11-10",
    ]);
    expect(next.earlier).toBeUndefined();
  });
});

function savedWords(words: number, at: string): EssayWords {
  return {
    id: 1,
    essay: HABITS,
    active: true,
    quest: LIFE,
    title: "Chapter 2",
    at: new Date(at),
    words,
  };
}

const SAMPLE_WORDS = 120;
const HEALTH_AFTER_ALL_ATTACKS = 91;
const HEALTH_AFTER_ONE_HEAL = 99;
const WORDS_TO_SLAY = 1001;
const SPINE_BEETLE_EXPERIENCE = 10;

describe("stat sheet replay", () => {
  test.each([
    { monster: fixtureMonster("draugr"), written: 0, lost: 7 },
    { monster: fixtureMonster("draugr"), written: 299, lost: 2 },
    { monster: fixtureMonster("draugr"), written: 300, lost: 1 },
    { monster: fixtureMonster("draugr"), written: 350, lost: 0 },
    { monster: fixtureMonster("lich"), written: 0, lost: 14 },
  ])(
    "$monster.name takes $lost health after $written words",
    ({ monster, written, lost }) => {
      const activity = fixtureActivity(
        facts({
          fights: [
            { ...fixtureFight(new Date("2026-11-27T14:00:00Z")), monster },
          ],
          words: [savedWords(written, "2026-11-27T15:00:00Z")],
        }),
      );

      expect(activity.health).toBe(MAX_HEALTH - lost);
    },
  );

  test.each([
    { monster: fixtureMonster("draugr"), damage: 2.4 },
    { monster: fixtureMonster("skeleton"), damage: 0 },
    { monster: fixtureMonster("spine-beetle"), damage: 1.2 },
    { monster: fixtureMonster("clutter-gnome"), damage: 0.6 },
    { monster: SNOOZE_IMP, damage: 0 },
  ])(
    "$monster.name takes $damage hit points from 120 words",
    ({ monster, damage }) => {
      const activity = fixtureActivity(
        facts({
          fights: [{ ...fixtureFight(NOW_START), monster }],
          words: [savedWords(SAMPLE_WORDS, "2026-11-28T10:00:00Z")],
        }),
      );

      expect(activity.fight?.hitPointsLeft).toBe(monster.hitPoints - damage);
    },
  );

  test.each([
    { bite: 4, health: HEALTH_AFTER_ALL_ATTACKS, outcome: undefined },
    { bite: MAX_HEALTH, health: 0, outcome: "defeated" },
  ])(
    "logs every simultaneous midnight attack when the bite costs $bite health",
    ({ bite, health, outcome }) => {
      const monster = {
        ...fixtureMonster("spine-beetle"),
        bite,
        missedRecurring: 3,
      };
      const startedAt = new Date("2026-11-27T14:00:00Z");
      const activity = fixtureActivity(
        facts({
          tasks: [daily("Stretch")],
          fights: [{ ...fixtureFight(startedAt), monster }],
          words: [savedWords(SAMPLE_WORDS, "2026-11-27T15:00:00Z")],
        }),
      );

      const [today, yesterday] = activity.days;

      expect(yesterday?.entries).toStrictEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: "missing", health: -3 }),
          expect.objectContaining({ kind: "bite", health: -bite }),
          expect.objectContaining({
            kind: "word-shortfall",
            words: 120,
            goal: 200,
            health: -2,
          }),
        ]),
      );
      expect(yesterday?.end.health).toBe(health);
      expect(today?.start.health).toBe(health);
      expect(activity.health).toBe(health);
      expect(activity.fightResult?.outcome).toBe(outcome);
    },
  );

  test("a one-off check-off hits a biting monster without healing", () => {
    const monster = fixtureMonster("heel-hound");
    const startedAt = new Date("2026-11-27T14:00:00Z");
    const activity = fixtureActivity(
      facts({
        tasks: [daily(BANK, { cadence: undefined })],
        events: [
          event("checking-off", "2026-11-28T08:00:00Z", { subject: BANK }),
        ],
        fights: [{ ...fixtureFight(startedAt), monster }],
      }),
    );

    expect(activity.health).toBe(MAX_HEALTH - monster.bite);
    expect(activity.fight).toMatchObject({
      hitPointsLeft: 11,
      checkOffsToday: 1,
      healingToday: 0,
    });
    expect(activity.atStake).toMatchObject([{ kind: "bite", health: -4 }]);
  });

  test("a recurring check-off heals while an immune monster takes no damage", () => {
    const monster = fixtureMonster("spine-beetle");
    const startedAt = new Date("2026-11-27T14:00:00Z");
    const activity = fixtureActivity(
      facts({
        tasks: [daily("Stretch")],
        events: [checkOff("Stretch", "2026-11-28T08:00:00Z")],
        fights: [{ ...fixtureFight(startedAt), monster }],
      }),
    );

    expect(activity.health).toBe(HEALTH_AFTER_ONE_HEAL);
    expect(activity.fight?.hitPointsLeft).toBe(SPINE_BEETLE_EXPERIENCE);
  });

  test("a word save that reaches the monster's hit points replays its slaying after closure", () => {
    const monster = fixtureMonster("spine-beetle");
    const closedAt = new Date("2026-11-28T13:00:00Z");
    const activity = fixtureActivity(
      facts({
        fights: [{ ...fixtureFight(NOW_START), monster, closedAt }],
        words: [savedWords(WORDS_TO_SLAY, "2026-11-28T10:00:00Z")],
      }),
    );

    expect(activity.fight).toBeUndefined();
    expect(activity.days[0]?.entries).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "word-save", words: 1001 }),
        expect.objectContaining({ kind: "slaying", experience: 10 }),
      ]),
    );
    expect(activity.experience.slayingExperience).toBe(SPINE_BEETLE_EXPERIENCE);
  });
});
