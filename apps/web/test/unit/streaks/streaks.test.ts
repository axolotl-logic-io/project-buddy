// The streaks of a quest's recurring tasks: the date of a moment in the
// owner's time zone, the day, week or month that holds it, each task's
// streak, the missed periods that end them, and Home's table.

import { describe, expect, test } from "vitest";
import {
  addPeriods,
  type Cadence,
  localDate,
  markRows,
  periodOf,
  sharedDates,
  sharedPeriods,
  streakLengths,
  type TaskHistory,
  type TrackedTask,
  withMark,
} from "@/shared/domain/streaks/streaks.ts";

const TODAY = "2026-11-20";
const STRETCH = 1;
const SKETCH = 2;
const DAY_MS = 86_400_000;
// Home's table's dates: a week, ending today.
const WEEK = 7;
// Longer than the periods visible on Home.
const LONG_STREAK = 44;
const FOUR_PRIOR_DAYS = 4;
const TWO_PRIOR_PERIODS = 2;

function history(
  checkOffs: Readonly<Record<number, readonly string[]>>,
): TaskHistory {
  return {
    today: TODAY,
    timeZone: "UTC",
    checkOffs: Object.entries(checkOffs).map(([number, dates]) => ({
      number: Number(number),
      dates,
    })),
  };
}

function tracked(
  number: number,
  done: boolean,
  createdAt = new Date("2026-01-01T00:00:00Z"),
  cadence: Cadence = "daily",
): TrackedTask {
  return {
    number,
    text: `Task ${number}`,
    cadence,
    done,
    createdAt,
  };
}

const ADDED = new Date("2026-01-01T00:00:00Z");

// The dates count days before today, newest last.
function daysBefore(count: number): string[] {
  return Array.from({ length: count }, (_, index) => {
    const moment = Date.parse(`${TODAY}T00:00:00Z`) - (count - index) * DAY_MS;
    return new Date(moment).toISOString().slice(0, 10);
  });
}

describe("localDate", () => {
  test("gives the date in the time zone, not in UTC", () => {
    const moment = new Date("2026-11-20T03:30:00Z");

    expect(localDate(moment, "UTC")).toBe("2026-11-20");
    expect(localDate(moment, "America/Los_Angeles")).toBe("2026-11-19");
    expect(localDate(moment, "Pacific/Auckland")).toBe("2026-11-20");
    expect(
      localDate(new Date("2026-11-20T12:00:00Z"), "Pacific/Auckland"),
    ).toBe("2026-11-21");
  });
});

describe("streakLengths", () => {
  test("counts the days up to yesterday until today's check-off, then today too", () => {
    const checkOffs = history({
      [STRETCH]: ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19"],
    });

    expect(
      streakLengths(checkOffs, [tracked(STRETCH, false)]).get(STRETCH),
    ).toBe(FOUR_PRIOR_DAYS);
    expect(
      streakLengths(checkOffs, [tracked(STRETCH, true)]).get(STRETCH),
    ).toBe(FOUR_PRIOR_DAYS + 1);
  });

  test("a day missed yesterday ends the streak", () => {
    const checkOffs = history({ [STRETCH]: daysBefore(2).slice(0, 1) });

    expect(
      streakLengths(checkOffs, [tracked(STRETCH, false)]).get(STRETCH),
    ).toBe(0);
  });

  test("each task keeps its own streak", () => {
    const lengths = streakLengths(
      history({ [STRETCH]: daysBefore(2), [SKETCH]: daysBefore(1) }),
      [tracked(STRETCH, true), tracked(SKETCH, false)],
    );

    expect(lengths.get(STRETCH)).toBe(TWO_PRIOR_PERIODS + 1);
    expect(lengths.get(SKETCH)).toBe(1);
  });

  test("a long streak counts every consecutive period", () => {
    const chain = streakLengths(
      history({ [STRETCH]: daysBefore(LONG_STREAK) }),
      [tracked(STRETCH, true)],
    ).get(STRETCH);

    expect(chain).toBe(LONG_STREAK + 1);
  });

  test("a weekly task counts weeks, with any day of each week", () => {
    // Today is Friday 20 November, in the week that started on Sunday the 15th.
    // The two previous weeks have check-offs. The week before them has none.
    const checkOffs = history({
      [STRETCH]: ["2026-10-24", "2026-11-01", "2026-11-14"],
    });

    expect(
      streakLengths(checkOffs, [tracked(STRETCH, false, ADDED, "weekly")]).get(
        STRETCH,
      ),
    ).toBe(2);
    expect(
      streakLengths(checkOffs, [tracked(STRETCH, true, ADDED, "weekly")]).get(
        STRETCH,
      ),
    ).toBe(TWO_PRIOR_PERIODS + 1);
  });

  test("a monthly task counts months, and a month without a check-off ends it", () => {
    const checkOffs = history({
      [STRETCH]: ["2026-07-30", "2026-09-02", "2026-10-31"],
    });

    expect(
      streakLengths(checkOffs, [tracked(STRETCH, true, ADDED, "monthly")]).get(
        STRETCH,
      ),
    ).toBe(TWO_PRIOR_PERIODS + 1);
  });
});

describe("periods", () => {
  test("a week starts on Sunday and a month on the 1st", () => {
    expect(periodOf(TODAY, "daily")).toBe(TODAY);
    expect(periodOf(TODAY, "weekly")).toBe("2026-11-15");
    expect(periodOf("2026-11-21", "weekly")).toBe("2026-11-15");
    expect(periodOf("2026-11-22", "weekly")).toBe("2026-11-22");
    expect(periodOf(TODAY, "monthly")).toBe("2026-11-01");
  });

  test("periods step across months and years", () => {
    const threeBack = -3;
    const twoOn = 2;

    expect(addPeriods(TODAY, "daily", -WEEK)).toBe("2026-11-13");
    expect(addPeriods(TODAY, "weekly", threeBack)).toBe("2026-10-25");
    expect(addPeriods("2026-01-31", "monthly", -1)).toBe("2025-12-01");
    expect(addPeriods(TODAY, "monthly", twoOn)).toBe("2027-01-01");
  });
});

describe("Home's table", () => {
  test("several quests share the dates up to the newest of their todays", () => {
    expect(sharedDates([], WEEK)).toStrictEqual([]);
    expect(sharedDates(["2026-11-19", TODAY], WEEK)).toStrictEqual([
      ...daysBefore(WEEK - 1),
      TODAY,
    ]);
  });

  test("weeks and months are shared up to the newest of the todays", () => {
    expect(
      sharedPeriods(["2026-11-21", "2026-11-22"], "weekly", 2),
    ).toStrictEqual(["2026-11-15", "2026-11-22"]);
    expect(sharedPeriods([TODAY], "monthly", 2)).toStrictEqual([
      "2026-10-01",
      "2026-11-01",
    ]);
  });

  test("marks each date done, missed, pending today, or not done before the task was added", () => {
    const [d1, d2, d3] = ["2026-11-17", "2026-11-18", "2026-11-19"];
    const rows = markRows(
      history({ [STRETCH]: [d1, d3], [SKETCH]: [d1, d3] }),
      [
        tracked(STRETCH, false, new Date(`${d1}T09:00:00Z`)),
        tracked(SKETCH, true, new Date(`${d3}T09:00:00Z`)),
      ],
      [d1, d2, d3, TODAY],
    );

    expect(rows).toStrictEqual([
      {
        number: STRETCH,
        text: "Task 1",
        marks: ["done", "missed", "done", "pending"],
      },
      {
        number: SKETCH,
        text: "Task 2",
        marks: ["done", "unadded", "done", "done"],
      },
    ]);
  });

  test("a task added late in the evening is added on its owner's date", () => {
    const rows = markRows(
      { ...history({}), timeZone: "America/Los_Angeles" },
      [tracked(STRETCH, false, new Date(`${TODAY}T03:00:00Z`))],
      ["2026-11-18", "2026-11-19", TODAY],
    );

    expect(rows[0]?.marks).toStrictEqual(["unadded", "missed", "pending"]);
  });

  test("a date after a quest's today is untracked", () => {
    const rows = markRows(
      history({}),
      [tracked(STRETCH, false)],
      [TODAY, "2026-11-21"],
    );

    expect(rows[0]?.marks).toStrictEqual(["pending", "untracked"]);
  });

  test("a mark today changes the task's own check", () => {
    const tasks = [tracked(STRETCH, false)];
    const before = history({});
    const after = withMark(before, tasks, {
      number: STRETCH,
      date: TODAY,
      done: true,
    });

    expect(after.history).toBe(before);
    expect(after.tasks).toStrictEqual([tracked(STRETCH, true)]);
  });

  test("a mark on an earlier date adds or takes back that day", () => {
    const [d1, d2] = ["2026-11-18", "2026-11-19"];
    const tasks = [tracked(STRETCH, false)];
    const marked = withMark(history({ [STRETCH]: [d2] }), tasks, {
      number: STRETCH,
      date: d1,
      done: true,
    });

    expect(marked.tasks).toBe(tasks);
    expect(marked.history.checkOffs).toStrictEqual([
      { number: STRETCH, dates: [d1, d2] },
    ]);
    expect(
      withMark(marked.history, tasks, {
        number: STRETCH,
        date: d2,
        done: false,
      }).history.checkOffs,
    ).toStrictEqual([{ number: STRETCH, dates: [d1] }]);
  });

  test("a mark in the current week changes a weekly task's own check", () => {
    const tasks = [tracked(STRETCH, false, ADDED, "weekly")];
    const before = history({});
    const after = withMark(before, tasks, {
      number: STRETCH,
      date: "2026-11-16",
      done: true,
    });

    expect(after.history).toBe(before);
    expect(after.tasks[0]?.done).toBe(true);
  });

  test("a mark in an earlier month adds that month, or takes back every check-off in it", () => {
    const tasks = [tracked(STRETCH, false, ADDED, "monthly")];
    const before = history({ [STRETCH]: ["2026-10-03", "2026-10-20"] });

    expect(
      withMark(before, tasks, {
        number: STRETCH,
        date: "2026-10-01",
        done: false,
      }).history.checkOffs,
    ).toStrictEqual([{ number: STRETCH, dates: [] }]);
    expect(
      withMark(before, tasks, {
        number: STRETCH,
        date: "2026-09-01",
        done: true,
      }).history.checkOffs,
    ).toStrictEqual([
      { number: STRETCH, dates: ["2026-09-01", "2026-10-03", "2026-10-20"] },
    ]);
  });
});
