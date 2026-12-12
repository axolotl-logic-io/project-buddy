// What a date is (use-cases/lists.md, use_case_date_lists): a list item of
// a Dates list, with one line of text and a calendar day, which is past
// once its day ends in its quest owner's time zone. Days are ISO calendar
// dates, compared as text, and a quest's today is its owner's
// (src/lists/quest-today.ts). It imports nothing from the server, so
// pages, dialogs and tests can use it.
import { addDays, type LocalDate, periodOf } from "@/streaks/streaks.ts";

const DAY_MS = 86_400_000;
const WEEK_DAYS = 7;
// A date this many days off or more is months away, not weeks.
const MONTHS_FROM = 63;
// The mean length of a month, in days.
const MONTH_DAYS = 30.436_875;

// How far off a date is from its quest's today: today; past, by days;
// this week or the next, by days; or further off, by weeks or months.
type DateDistance =
  | { readonly kind: "today" }
  | { readonly kind: "past"; readonly days: number }
  | { readonly kind: "days"; readonly days: number }
  | { readonly kind: "weeks"; readonly weeks: number }
  | { readonly kind: "months"; readonly months: number };

function utc(day: LocalDate): number {
  return Date.parse(`${day}T00:00:00Z`);
}

// Days from one date to another, negative when it comes before.
function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((utc(to) - utc(from)) / DAY_MS);
}

// Whether the date's day has ended by today.
function isPast(day: LocalDate, today: LocalDate): boolean {
  return day < today;
}

function distance(day: LocalDate, today: LocalDate): DateDistance {
  const days = daysBetween(today, day);
  if (days === 0) {
    return { kind: "today" };
  }
  if (days < 0) {
    return { kind: "past", days: -days };
  }
  const nextWeek = addDays(periodOf(today, "weekly"), WEEK_DAYS);
  if (periodOf(day, "weekly") <= nextWeek) {
    return { kind: "days", days };
  }
  if (days < MONTHS_FROM) {
    return { kind: "weeks", weeks: Math.round(days / WEEK_DAYS) };
  }
  return { kind: "months", months: Math.round(days / MONTH_DAYS) };
}

// The first date of the date's month.
function monthStart(day: LocalDate): LocalDate {
  return `${day.slice(0, "YYYY-MM".length)}-01`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

// The same day of the month count months later, or earlier when count is
// negative, or the month's last day when it is shorter.
function addMonths(day: LocalDate, count: number): LocalDate {
  const date = new Date(utc(day));
  const first = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + count, 1),
  );
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth();
  const dayOfMonth = Math.min(date.getUTCDate(), daysInMonth(year, month));
  return new Date(Date.UTC(year, month, dayOfMonth))
    .toISOString()
    .slice(0, "YYYY-MM-DD".length);
}

// The weeks that hold the date's month, Monday first, each of seven dates,
// with the days of the months before and after that fill them.
function monthWeeks(day: LocalDate): LocalDate[][] {
  const first = monthStart(day);
  const last = addDays(addMonths(first, 1), -1);
  const weeks: LocalDate[][] = [];
  for (
    let monday = periodOf(first, "weekly");
    monday <= last;
    monday = addDays(monday, WEEK_DAYS)
  ) {
    weeks.push(
      Array.from({ length: WEEK_DAYS }, (_, offset) => addDays(monday, offset)),
    );
  }
  return weeks;
}

// A list's dates, as the store gives them in day order, split into those
// past and those of today or later.
function splitPast<Item extends { readonly day: LocalDate | null }>(
  items: readonly Item[],
  today: LocalDate,
): { readonly past: Item[]; readonly coming: Item[] } {
  const past: Item[] = [];
  const coming: Item[] = [];
  for (const item of items) {
    if (item.day !== null && isPast(item.day, today)) {
      past.push(item);
    } else {
      coming.push(item);
    }
  }
  return { past, coming };
}

export type { DateDistance };
export {
  addMonths,
  daysBetween,
  distance,
  isPast,
  monthStart,
  monthWeeks,
  splitPast,
};
