import { describe, expect, test } from "vitest";
import {
  EVENT_KIND_WEIGHTS,
  NO_EVENTS,
} from "@/shared/domain/experience/experience.ts";
import {
  type EssayWords,
  type GrimoireRef,
  HEALING,
  MAX_HEALTH,
  type RecordedEvent,
  type WatchedTask,
} from "@/shared/domain/health/health.ts";
import { fightView } from "@/shared/presentation/fights/fight-view.ts";
import {
  type FixtureActivityFacts,
  fixtureActivity,
  fixtureFight,
  fixtureMonster,
  GHOUL,
  SKELETON,
} from "../../support/fights-test-kit.ts";
import {
  grimoireIdFixture,
  passageIdFixture,
} from "../../support/id-fixtures.ts";

const LIFE: GrimoireRef = {
  id: grimoireIdFixture("162f94f7-e88c-4978-bd9d-77d5703b3255"),
  name: "Life",
};
const SPANISH: GrimoireRef = {
  id: grimoireIdFixture("2a3b4c5d-6e7f-4a8b-9c0d-1e2f3a4b5c6d"),
  name: "Learn Spanish",
};

const NOW = new Date("2026-11-28T15:00:00Z");
const NOW_START = new Date("2026-11-28T00:00:00Z");
const SINCE = new Date("2026-11-26T00:00:00Z");
// Issue #1296's Background: health before and after yesterday's damage.
const WORN = 60;
const WORN_AND_MISSED: number = WORN - GHOUL.missedRecurring;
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
    taskKey: "",
    gainedAt: at,
    recordedAt: at,
    timeZone: "UTC",
    quest: LIFE,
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
    taskKey: task,
    cadence: "daily",
  });
}

// The task list the tests' tasks are in.
const HABITS = passageIdFixture();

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

describe("activity replay", () => {
  test("applies damage when each quest reaches midnight in its time zone", () => {
    const tasks = [
      daily("Floss"),
      { ...SPANISH_DAILY, timeZone: "Asia/Tokyo" },
    ];
    const before = fixtureActivity(
      facts({ now: new Date("2026-11-28T14:59:59Z"), tasks }),
    );
    const after = fixtureActivity(
      facts({ now: new Date("2026-11-28T15:00:00Z"), tasks }),
    );

    expect(after.health).toBe(before.health - GHOUL.missedRecurring);
  });

  test("starts with full health", () => {
    const activity = fixtureActivity(facts());

    expect(activity.health).toBe(MAX_HEALTH);
  });

  test("damages each missed period at the midnight that ends it", () => {
    const activity = fixtureActivity(
      facts({ tasks: [daily("Floss"), daily("Stretch")] }),
    );

    expect(activity.health).toBe(MAX_HEALTH - 2 * 2 * GHOUL.missedRecurring);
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

    expect(activity.health).toBe(MAX_HEALTH - GHOUL.missedRecurring);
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

    expect(activity.health).toBe(
      MAX_HEALTH - 2 * GHOUL.missedRecurring + 2 * HEALING,
    );
  });

  // The Background of issue #1296: a daily task, Stretch, added on the 27th
  // and missed that day, and a user worn down to 80 by other damage.
  describe("a check-off made after its period ended", () => {
    const stretch = daily("Stretch", {
      createdAt: new Date("2026-11-27T08:00:00Z"),
    });
    // Ten periods of an older task, missed on the 18th to the 27th, cost 40 health.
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
      expect(checkedOff.fight?.hitPointsLeft).toBe(GHOUL.hitPoints - 2);
    });

    test("for a week sits at the end of that week, on its Saturday", () => {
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

      expect(activity.entries).toContainEqual(
        expect.objectContaining({
          kind: "checking-off",
          at: new Date("2026-11-14T23:59:59.999Z"),
        }),
      );
    });

    test("for a period that ended before the user's health began stays on the day it was made", () => {
      const activity = fixtureActivity(
        facts({
          events: [
            checkOff("Floss", "2026-11-27T09:00:00Z", "2026-11-24T12:00:00Z"),
          ],
        }),
      );

      expect(activity.entries).toContainEqual(
        expect.objectContaining({
          kind: "checking-off",
          at: new Date("2026-11-27T09:00:00Z"),
        }),
      );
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

    expect(caughtUp.health - missedWeek.health).toBe(GHOUL.missedRecurring);
  });

  test("does no damage for periods that ended before the user watched the task", () => {
    const activity = fixtureActivity(
      facts({
        tasks: [
          daily("Floss", { watchedFrom: new Date("2026-11-27T10:00:00Z") }),
        ],
      }),
    );

    expect(activity.health).toBe(MAX_HEALTH - GHOUL.missedRecurring);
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
          event("checking-off", "2026-11-28T09:00:00Z", { taskKey: BANK }),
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

    expect(checked.fight?.hitPointsLeft).toBe(GHOUL.hitPoints - 2);
    expect(unchecked.fight?.hitPointsLeft).toBe(GHOUL.hitPoints);
    expect(unchecked.health).toBe(checked.health - HEALING);
  });

  test("unchecking a one-off task that slew the monster reopens the fight", () => {
    const subjects = Array.from(
      { length: SKELETON.hitPoints / 2 },
      (_, index) => `Errand ${index + 1}`,
    );
    const tasks = subjects.map((text) => daily(text, { cadence: undefined }));
    const checkOffs = subjects.map((subject, index) =>
      event(
        "checking-off",
        new Date(NOW.getTime() - subjects.length + index).toISOString(),
        { taskKey: subject },
      ),
    );
    const slain = fixtureActivity(
      facts({
        tasks,
        events: checkOffs,
        fights: [{ ...fixtureFight(NOW_START), monster: SKELETON }],
      }),
    );
    const restored = fixtureActivity(
      facts({
        tasks,
        events: checkOffs.slice(0, -1),
        fights: [{ ...fixtureFight(NOW_START), monster: SKELETON }],
      }),
    );

    expect(slain.fightResult).toMatchObject({
      monster: SKELETON,
      outcome: "slaying",
      experience: SKELETON.hitPoints,
      health: 0,
    });
    expect(slain.fight).toBeUndefined();
    expect(restored.fightResult).toBeUndefined();
    expect(restored.fight?.hitPointsLeft).toBe(2);
    expect(restored.entries).not.toContainEqual(
      expect.objectContaining({ kind: "slaying" }),
    );

    const card = fightView(restored);

    expect(card.result).toBeUndefined();
    expect(restored.bestiary.total).toBe(0);
    expect(restored.experience.slayingExperience).toBe(0);
  });

  test("a one-off check-off before the fight cannot hit", () => {
    const activity = fixtureActivity(
      facts({
        tasks: [daily(BANK, { cadence: undefined, done: true })],
        fights: [fixtureFight(new Date("2026-11-28T10:00:00Z"))],
        events: [
          event("checking-off", "2026-11-28T09:00:00Z", { taskKey: BANK }),
        ],
      }),
    );

    expect(activity.fight?.hitPointsLeft).toBe(GHOUL.hitPoints);
    expect(activity.entries).toContainEqual(
      expect.objectContaining({ kind: "checking-off", hits: [] }),
    );
  });

  test("an open one-off task costs no health through midnight", () => {
    const activity = fixtureActivity(
      facts({ tasks: [daily(BANK, { cadence: undefined })] }),
    );

    expect(activity.fight?.hitPointsLeft).toBe(GHOUL.hitPoints);
    expect(activity.health).toBe(MAX_HEALTH);
    expect(activity.atStake).toStrictEqual([]);
  });

  test("leaves out events from before the user's health began", () => {
    const activity = fixtureActivity(
      facts({ events: [checkOff("Floss", "2026-11-25T08:00:00Z")] }),
    );

    expect(activity.entries).toStrictEqual([]);
  });

  test("puts unchecked daily and weekly tasks at stake on Saturday night by grimoire", () => {
    const activity = fixtureActivity(
      facts({
        tasks: [
          daily("Floss"),
          daily("Stretch", { done: true }),
          daily("Repaso", { quest: SPANISH }),
          daily("Water plants", { cadence: "weekly" }),
          daily("Pay rent", { cadence: "monthly" }),
        ],
      }),
    );

    expect(activity.atStake).toStrictEqual([
      {
        kind: "missing",
        quest: LIFE,
        tasks: [
          { text: "Floss", list: HABITS },
          { text: "Water plants", list: HABITS },
        ],
        health: -2 * GHOUL.missedRecurring,
        monster: GHOUL,
        fightId: fixtureFight(SINCE).id,
      },
      {
        kind: "missing",
        quest: SPANISH,
        tasks: [{ text: "Repaso", list: HABITS }],
        health: -GHOUL.missedRecurring,
        monster: GHOUL,
        fightId: fixtureFight(SINCE).id,
      },
    ]);
  });
});

function savedWords(words: number, at: string): EssayWords {
  return {
    essay: HABITS,
    active: true,
    quest: LIFE,
    at: new Date(at),
    words,
  };
}

const SAMPLE_WORDS = 120;
const HEALTH_AFTER_ALL_ATTACKS = 88;
const HEALTH_AFTER_ONE_HEAL = 96;
const WORDS_TO_SLAY = 750;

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
    { monster: GHOUL, damage: 0 },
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
    "applies simultaneous midnight attacks when the bite costs $bite health",
    ({ bite, health, outcome }) => {
      const monster = {
        ...fixtureMonster("draugr"),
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

      expect(activity.health).toBe(health);
      expect(activity.fightResult?.outcome).toBe(outcome);
    },
  );

  test("a one-off check-off hits a biting monster without healing", () => {
    const monster = SKELETON;
    const startedAt = new Date("2026-11-27T14:00:00Z");
    const activity = fixtureActivity(
      facts({
        tasks: [daily(BANK, { cadence: undefined })],
        events: [
          event("checking-off", "2026-11-28T08:00:00Z", { taskKey: BANK }),
        ],
        fights: [{ ...fixtureFight(startedAt), monster }],
      }),
    );

    expect(activity.health).toBe(MAX_HEALTH - monster.bite);
    expect(activity.fight).toMatchObject({
      hitPointsLeft: 4,
      checkOffsToday: 1,
      healingToday: 0,
    });
    expect(activity.atStake).toMatchObject([
      { kind: "bite", health: -SKELETON.bite },
    ]);
  });

  test("a recurring check-off heals while an immune monster takes no damage", () => {
    const monster = fixtureMonster("draugr");
    const startedAt = new Date("2026-11-27T14:00:00Z");
    const activity = fixtureActivity(
      facts({
        tasks: [daily("Stretch")],
        events: [checkOff("Stretch", "2026-11-28T08:00:00Z")],
        fights: [{ ...fixtureFight(startedAt), monster }],
      }),
    );

    expect(activity.health).toBe(HEALTH_AFTER_ONE_HEAL);
    expect(activity.fight?.hitPointsLeft).toBe(monster.hitPoints);
  });

  test("a word save that reaches the monster's hit points replays its slaying after closure", () => {
    const monster = fixtureMonster("draugr");
    const closedAt = new Date("2026-11-28T13:00:00Z");
    const activity = fixtureActivity(
      facts({
        fights: [{ ...fixtureFight(NOW_START), monster, closedAt }],
        words: [savedWords(WORDS_TO_SLAY, "2026-11-28T10:00:00Z")],
      }),
    );

    expect(activity.fight).toBeUndefined();
    expect(activity.experience.slayingExperience).toBe(monster.hitPoints);
  });
});
