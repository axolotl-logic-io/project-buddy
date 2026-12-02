// Experience's rules: how event counts weigh into experience, where the
// triangular curve starts each circle, the titles circles take, and what a
// change to a quest's Tasks gains or takes back.

import { describe, expect, test } from "vitest";
import {
  circleAt,
  circleStart,
  eventsByExperience,
  experienceOf,
  NO_EVENTS,
  nextTitleOf,
} from "@/experience/experience.ts";

// Where circles start: circle n at 5 · n(n − 1) / 2.
const STARTS = [
  { circle: 1, start: 0 },
  { circle: 2, start: 5 },
  { circle: 3, start: 15 },
  { circle: 4, start: 30 },
  { circle: 10, start: 225 },
];

// The first and last circle each title covers, with the title.
const TITLES = [
  { first: 1, last: 9, title: "Initiate" },
  { first: 10, last: 19, title: "Apprentice" },
  { first: 20, last: 29, title: "Practitioner" },
  { first: 30, last: 39, title: "Expert" },
  { first: 40, last: 59, title: "Master" },
  { first: 60, last: 79, title: "Pathfinder" },
  { first: 80, last: 99, title: "Grand Master" },
  { first: 100, last: 149, title: "Legendary" },
  { first: 150, last: 200, title: "Transcendent" },
] as const;

function titleAt(circle: number): string {
  return experienceOf({ ...NO_EVENTS, adding: circleStart(circle) }).title;
}

describe("circles", () => {
  test("each circle needs five more experience than the one before", () => {
    expect(STARTS.map(({ circle }) => circleStart(circle))).toEqual(
      STARTS.map(({ start }) => start),
    );
  });

  test("experience reaches the circle whose start it has passed", () => {
    for (const { circle, start } of STARTS) {
      expect(circleAt(start)).toBe(circle);
      expect(circleAt(start - 1)).toBe(Math.max(1, circle - 1));
    }
  });

  test("circles take their title from the last titled circle reached", () => {
    for (const { first, last, title } of TITLES) {
      expect([titleAt(first), titleAt(last)]).toEqual([title, title]);
    }
  });

  test("the next title is the first one a later circle takes, until the last", () => {
    for (const [index, { first, last }] of TITLES.entries()) {
      const next = TITLES[index + 1];
      let expected: { circle: number; title: string } | undefined;
      if (next !== undefined) {
        expected = { circle: next.first, title: next.title };
      }
      expect([nextTitleOf(first), nextTitleOf(last)]).toEqual([
        expected,
        expected,
      ]);
    }
  });
});

test("events line up by the experience they earned, ties in their usual order", () => {
  const standings = eventsByExperience({
    adding: 6,
    "checking-off": 2,
    "completing-quests": 1,
    writing: 1,
    slaying: 0,
  });
  expect(standings).toEqual([
    { event: "completing-quests", counts: 1, experience: 9 },
    { event: "adding", counts: 6, experience: 6 },
    { event: "checking-off", counts: 2, experience: 6 },
    { event: "writing", counts: 1, experience: 1 },
    { event: "slaying", counts: 0, experience: 0 },
  ]);
});

test("events weigh into experience: a task three, a quest nine, and a hundred words one", () => {
  const experience = experienceOf({
    adding: 4,
    "checking-off": 1,
    "completing-quests": 1,
    writing: 1,
    slaying: 0,
  });
  expect(experience).toMatchObject({
    experience: 17,
    circle: 3,
    title: "Initiate",
    circleStart: 15,
    nextCircleStart: 30,
  });
});
