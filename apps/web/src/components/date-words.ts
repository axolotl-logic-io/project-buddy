// A date's day in words, from its quest's today (src/lists/dates.ts): its
// full name, its name in a status, when it is under its text and on Home,
// and its leaf's month and day of the month.
import {
  dayOfMonth,
  longMonthOf,
  longWeekdayOf,
  monthOf,
} from "@/components/calendar-days.ts";
import { distance, isPast } from "@/lists/dates.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { DATES_COPY, type DayParts } from "@/ui/copy/dates.ts";

interface DayWords {
  // "Thursday 3 December 2026".
  readonly name: string;
  // "Thursday 3 December", with its year when it isn't this one.
  readonly inStatus: string;
  // Under a date's text on its list: "Thursday · in 3 days".
  readonly when: string;
  // How far off it is alone, as on Home: "in 3 days".
  readonly countdown: string;
  // The leaf's month, shortened, and day of the month: "Dec", "3".
  readonly month: string;
  readonly dayOfMonth: string;
  readonly today: boolean;
  readonly past: boolean;
}

function dayWords(day: LocalDate, today: LocalDate): DayWords {
  const parts: DayParts = {
    weekday: longWeekdayOf(day),
    day: dayOfMonth(day),
    month: longMonthOf(day),
    year: day.slice(0, "YYYY".length),
  };
  const thisYear =
    day.slice(0, "YYYY".length) === today.slice(0, "YYYY".length);
  const away = distance(day, today);
  return {
    name: DATES_COPY.dayName(parts),
    inStatus: DATES_COPY.dayInStatus(parts, thisYear),
    when: DATES_COPY.when(away, parts, thisYear),
    countdown: DATES_COPY.countdown(away),
    month: monthOf(day),
    dayOfMonth: parts.day,
    today: day === today,
    past: isPast(day, today),
  };
}

export type { DayWords };
export { dayWords };
