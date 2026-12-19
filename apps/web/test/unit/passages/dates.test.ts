// What a date is (use-cases/passages.md, use_case_prophecies_passages): how far off it
// is from its quest's today, in words under its text and on Home, its
// calendar's weeks and months, and its list's Past fold. Today is the
// issue's Background's, Monday 30 November 2026.

import { describe, expect, test } from "vitest";
import {
  addMonths,
  daysBetween,
  distance,
  monthWeeks,
  splitPast,
} from "@/shared/domain/passages/dates.ts";
import { dayWords } from "@/shared/presentation/dates/date-words.ts";

const TODAY = "2026-11-30";
// Days from today to the thesis defense, and back to the committee
// meeting.
const TO_DEFENSE = 92;
const FROM_COMMITTEE = -12;
// Weeks on the calendar of December 2026, and of February 2027.
const DECEMBER_WEEKS = 5;
const FEBRUARY_WEEKS = 4;

describe("use_case_prophecies_passages: a date's when-line", () => {
  test.each([
    ["2026-11-18", "12 days ago"],
    ["2026-11-29", "1 day ago"],
    ["2026-11-30", "Today"],
    ["2026-12-01", "Tuesday · in 1 day"],
    ["2026-12-03", "Thursday · in 3 days"],
    // Next week's Sunday is the last day named by its weekday.
    ["2026-12-13", "Sunday · in 13 days"],
    ["2026-12-14", "in 2 weeks"],
    ["2026-12-31", "in 4 weeks"],
    // Another year's dates say their year first.
    ["2027-01-15", "2027 · in 7 weeks"],
    ["2027-03-02", "2027 · in 3 months"],
    ["2025-11-30", "2025 · 365 days ago"],
  ])("%s is “%s”", (day, when) => {
    expect(dayWords(day, TODAY).when).toBe(when);
  });

  test("omits the weekday and year in the countdown on Home", () => {
    expect(dayWords("2026-12-03", TODAY).countdown).toBe("in 3 days");
    expect(dayWords("2027-01-15", TODAY).countdown).toBe("in 7 weeks");
  });

  test("a date's day in full, in a status and on its leaf", () => {
    expect(dayWords("2026-12-03", TODAY)).toMatchObject({
      name: "Thursday 3 December 2026",
      inStatus: "Thursday 3 December",
      month: "Dec",
      dayOfMonth: "3",
      today: false,
      past: false,
    });
    expect(dayWords("2027-01-15", TODAY).inStatus).toBe(
      "Friday 15 January 2027",
    );
    expect(dayWords(TODAY, TODAY)).toMatchObject({ today: true, past: false });
    expect(dayWords("2026-11-29", TODAY)).toMatchObject({
      today: false,
      past: true,
    });
  });

  test("the distance in days crosses months and years", () => {
    expect(daysBetween(TODAY, "2027-03-02")).toBe(TO_DEFENSE);
    expect(daysBetween(TODAY, "2026-11-18")).toBe(FROM_COMMITTEE);
    expect(distance("2027-03-02", TODAY)).toStrictEqual({
      kind: "months",
      months: 3,
    });
  });
});

describe("use_case_prophecies_passages: the calendar", () => {
  test("a month's weeks start on Monday and fill out with the days around it", () => {
    const weeks = monthWeeks("2026-12-03");

    expect(weeks).toHaveLength(DECEMBER_WEEKS);
    expect(weeks[0]).toStrictEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
    expect(weeks.at(-1)?.at(-1)).toBe("2027-01-03");
    // February 2027 starts on a Monday and fills four weeks exactly.
    expect(monthWeeks("2027-02-14")).toHaveLength(FEBRUARY_WEEKS);
  });

  test("keeps the day of the month or uses its last day on Page Up and Page Down", () => {
    expect(addMonths("2026-12-03", 1)).toBe("2027-01-03");
    expect(addMonths("2026-12-03", -1)).toBe("2026-11-03");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
  });
});

describe("use_case_prophecies_passages: the Past fold", () => {
  test("holds the dates before today, oldest first, and leaves today's out", () => {
    const dates = [
      { text: "Committee meeting", day: "2026-11-18" },
      { text: "Chapter 2 draft due", day: "2026-11-25" },
      { text: "Advisor check-in", day: TODAY },
      { text: "Conference abstract due", day: "2026-12-03" },
    ];

    expect(splitPast(dates, TODAY)).toStrictEqual({
      past: dates.slice(0, 2),
      coming: dates.slice(2),
    });
  });
});
