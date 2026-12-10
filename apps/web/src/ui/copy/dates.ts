import type { DateDistance } from "@/lists/dates.ts";
import { formatCount } from "./count.ts";

// The parts of a date's day in words.
interface DayParts {
  readonly weekday: string;
  readonly day: string;
  readonly month: string;
  readonly year: string;
}

function counted(count: number, one: string, many: string): string {
  if (count === 1) {
    return `1 ${one}`;
  }
  return `${formatCount(count)} ${many}`;
}

// How far off a date is, alone: "Today", "in 3 days", "12 days ago".
function countdown(distance: DateDistance): string {
  switch (distance.kind) {
    case "today":
      return "Today";
    case "past":
      return `${counted(distance.days, "day", "days")} ago`;
    case "days":
      return `in ${counted(distance.days, "day", "days")}`;
    case "weeks":
      return `in ${counted(distance.weeks, "week", "weeks")}`;
    case "months":
      return `in ${counted(distance.months, "month", "months")}`;
    default: {
      const exhaustive: never = distance;
      return exhaustive;
    }
  }
}

// A Dates scroll's dates (src/lists/dates.ts): each a calendar leaf, its
// text and when it is; the Past fold; the dialog that adds a date or
// changes its day; and Home's Coming Up.
const DATES_COPY = {
  // A date's day in full: "Thursday 3 December 2026".
  dayName: ({ weekday, day, month, year }: DayParts): string =>
    `${weekday} ${day} ${month} ${year}`,
  // A day in a status, without its year in the current year: "Thursday 3
  // December".
  dayInStatus: (
    { weekday, day, month, year }: DayParts,
    thisYear: boolean,
  ): string => {
    if (thisYear) {
      return `${weekday} ${day} ${month}`;
    }
    return `${weekday} ${day} ${month} ${year}`;
  },
  countdown,
  // Under a date's text on its scroll: its weekday this week and the next,
  // its year when it isn't this one, and how far off it is.
  when: (
    distance: DateDistance,
    { weekday, year }: Pick<DayParts, "weekday" | "year">,
    thisYear: boolean,
  ): string => {
    const parts: string[] = [];
    if (!thisYear && distance.kind !== "today") {
      parts.push(year);
    }
    if (distance.kind === "days") {
      parts.push(weekday);
    }
    parts.push(countdown(distance));
    return parts.join(" · ");
  },
  // The fold at the top of a Dates scroll that holds its past dates, with
  // their count.
  past: "Past",
  pastCount: (count: number): string => `Past · ${formatCount(count)}`,
  // A date's leaf on its scroll, which opens Change date.
  changeDay: (text: string, day: string): string =>
    `Change date of ${text}, ${day}`,
  // The status once a date is added, changed, or moved in from another
  // scroll.
  added: (text: string, day: string): string => `Added “${text}” for ${day}.`,
  changed: (text: string, day: string): string => `Saved “${text}” for ${day}.`,
  moved: (text: string, list: string, day: string): string =>
    `Moved “${text}” to ${list} for ${day}.`,
  // Under a Dates scroll's search box.
  hint: "Type to find an imprint. Add or Enter chooses the day of a new one.",
  matches: (count: number, text: string): string => {
    const adds = `Add or Enter chooses a day for “${text}”.`;
    if (count === 0) {
      return adds;
    }
    if (count === 1) {
      return `1 match. ${adds}`;
    }
    return `${formatCount(count)} matches. ${adds}`;
  },
  // The dialog that adds a date, or changes one's day, and its calendar.
  dialog: {
    addTitle: (list: string): string => `Add imprint to ${list}`,
    changeTitle: "Change date",
    close: "Close",
    text: "Text",
    date: "Date",
    previousMonth: "Previous month",
    nextMonth: "Next month",
    keys: "Arrow keys move a day or a week, Page Up and Page Down a month.",
    add: "Add imprint",
    save: "Save",
    adding: "Adding imprint…",
    saving: "Saving the date…",
    cancel: "Cancel",
    already: (text: string, day: string): string =>
      `“${text}” is already in the scroll on ${day}.`,
  },
  // Quick Add's second step, for a Dates scroll.
  quickAdd: {
    step: "Date",
    back: "Back",
  },
  // Home's dates of today or later, across the Active quests.
  home: {
    heading: "Coming Up",
    // Under a date's text, before its quest's name: "in 3 days · ".
    before: (away: string): string => `${away} · `,
    row: (text: string, day: string, quest: string): string =>
      `${text}, ${day}, ${quest}`,
    empty:
      "Nothing coming up. Add an imprint to a Dates scroll in Life or another Active quest.",
    // The row under the dates that adds one to a chosen Dates scroll, and
    // its status once the date is added.
    addDate: "Add imprint",
    field: "Imprint",
    hint: "Add or Enter chooses its day. Esc to close.",
    added: (text: string, list: string, day: string): string =>
      `Added “${text}” to ${list} for ${day}.`,
  },
} as const;

export type { DayParts };
export { DATES_COPY };
