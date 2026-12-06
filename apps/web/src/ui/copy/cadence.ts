import type { Cadence } from "@/streaks/streaks.ts";
import { formatCount } from "./count.ts";

interface CadenceWords {
  // The cadence on its own, as in "Repeats weekly" or "2 weekly".
  readonly adverb: string;
  readonly label: string;
  // The period, as in "3-week streak".
  readonly one: string;
  readonly many: string;
  // Home's grid of the recurring tasks with this cadence, and when their
  // periods start.
  readonly heading: string;
  readonly starts: string;
}

const WORDS: Readonly<Record<Cadence, CadenceWords>> = {
  daily: {
    adverb: "daily",
    label: "Daily",
    one: "day",
    many: "days",
    heading: "Dailies",
    starts: "Starts again at midnight",
  },
  weekly: {
    adverb: "weekly",
    label: "Weekly",
    one: "week",
    many: "weeks",
    heading: "Weeklies",
    starts: "Starts again on Monday at midnight",
  },
  monthly: {
    adverb: "monthly",
    label: "Monthly",
    one: "month",
    many: "months",
    heading: "Monthlies",
    starts: "Starts again on the 1st at midnight",
  },
};

// How often a recurring task repeats, and the day, week or month it
// repeats in, wherever a task's cadence or its streak is shown.
const CADENCE_COPY = {
  words: (cadence: Cadence): CadenceWords => WORDS[cadence],
  // A task menu's choice of cadence, and the recurring badge's name.
  repeat: (cadence: Cadence): string => `Repeat ${WORDS[cadence].adverb}`,
  repeats: (cadence: Cadence): string => `Repeats ${WORDS[cadence].adverb}`,
  choice: (cadence: Cadence | undefined): string => {
    if (cadence === undefined) {
      return "One-off";
    }
    return WORDS[cadence].label;
  },
  menu: (choice: string): string => `Repeat: ${choice}`,
  // A count of periods: "1 week", "3 weeks".
  periods: (cadence: Cadence, count: number): string => {
    const { one, many } = WORDS[cadence];
    if (count === 1) {
      return `${formatCount(count)} ${one}`;
    }
    return `${formatCount(count)} ${many}`;
  },
  // A streak's length as a modifier: "3-week streak".
  streak: (cadence: Cadence, count: number): string =>
    `${formatCount(count)}-${WORDS[cadence].one} streak`,
  // A week by its Monday, for screen readers and labels.
  weekOf: (monday: string): string => `week of ${monday}`,
} as const;

export { CADENCE_COPY };
