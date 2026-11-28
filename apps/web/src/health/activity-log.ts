// The Activity Log's pages: the days of a user's activity (src/health/
// health.ts) that one filter shows, seven to a page, and each day's rows.
// Items added to one list one after another share a row, and a row marks
// each circle the user reached. It imports nothing from the server.
import { z } from "zod";
import { circleAt, titleOf } from "@/experience/experience.ts";
import type {
  Activity,
  ActivityDay,
  ActivityEntry,
  QuestRef,
} from "@/health/health.ts";
import type { LocalDate } from "@/streaks/streaks.ts";

// Which entries the log shows: all of them, those that changed health, or
// those that changed experience.
const LOG_FILTERS = ["everything", "health", "experience"] as const;
const LOG_FILTER = z.enum(LOG_FILTERS);
type LogFilter = z.infer<typeof LOG_FILTER>;

const DAYS_PER_PAGE = 7;

// The id of a day's table in the log, which Home's lines open.
function logDayId(date: LocalDate): string {
  return `day-${date}`;
}

// One row of a day's table.
type LogRow =
  | {
      readonly kind: "entry";
      readonly entry: Exclude<ActivityEntry, { readonly kind: "adding" }>;
    }
  | {
      readonly kind: "added";
      readonly at: Date;
      readonly quest: QuestRef | undefined;
      readonly list: string | undefined;
      // The texts of the items still in the list, out of count added.
      readonly items: readonly string[];
      readonly count: number;
      readonly experience: number;
    }
  | {
      readonly kind: "circle";
      readonly at: Date;
      readonly circle: number;
      readonly title: string;
    };

interface LogDay extends ActivityDay {
  readonly rows: readonly LogRow[];
}

// A page of the log: its days, newest first, and the date to read the
// next page before, when there are earlier days.
interface LogPage {
  readonly days: readonly LogDay[];
  readonly earlier: LocalDate | undefined;
}

function shows(filter: LogFilter, entry: ActivityEntry): boolean {
  if (filter === "health") {
    return entry.health !== 0;
  }
  if (filter === "experience") {
    return entry.experience !== 0;
  }
  return true;
}

type AddingEntry = Extract<ActivityEntry, { readonly kind: "adding" }>;
type AddedRow = Extract<LogRow, { readonly kind: "added" }>;

// The row an addition makes, joining the row before when that added items
// to the same list.
function withAddition(
  last: LogRow | undefined,
  entry: AddingEntry,
): { readonly row: AddedRow; readonly joins: boolean } {
  const { item, list, quest } = entry;
  let named: readonly string[] = [];
  if (item !== undefined) {
    named = [item];
  }
  if (
    last?.kind === "added" &&
    last.quest?.id === quest?.id &&
    last.list === list
  ) {
    return {
      joins: true,
      row: {
        ...last,
        items: [...last.items, ...named],
        count: last.count + 1,
        experience: last.experience + entry.experience,
      },
    };
  }
  return {
    joins: false,
    row: {
      kind: "added",
      at: entry.at,
      quest,
      list,
      items: named,
      count: 1,
      experience: entry.experience,
    },
  };
}

// Adds an entry's row to rows, in the last row's place when it joins it.
function pushRow(rows: LogRow[], entry: ActivityEntry): void {
  if (entry.kind !== "adding") {
    rows.push({ kind: "entry", entry });
    return;
  }
  const { row, joins } = withAddition(rows.at(-1), entry);
  if (joins) {
    rows.pop();
  }
  rows.push(row);
}

// A row for each entry the filter shows, items added to one list in a row
// sharing one, and a row after each entry that reached a new circle.
function rowsOf(day: ActivityDay, filter: LogFilter): readonly LogRow[] {
  const rows: LogRow[] = [];
  let { experience } = day.start;
  for (const entry of day.entries) {
    const before = circleAt(experience);
    experience += entry.experience;
    const after = circleAt(experience);
    if (shows(filter, entry)) {
      pushRow(rows, entry);
    }
    if (after > before && filter !== "health") {
      rows.push({
        kind: "circle",
        at: entry.at,
        circle: after,
        title: titleOf(after),
      });
    }
  }
  return rows;
}

// The page of the log the filter shows before a date, or its first page
// without one. Today is always on the first page; an earlier day is only
// where the filter leaves it a row.
function logPage(
  activity: Activity,
  filter: LogFilter,
  before: LocalDate | undefined,
): LogPage {
  const days = activity.days
    .filter((day) => before === undefined || day.date < before)
    .map((day) => ({ ...day, rows: rowsOf(day, filter) }))
    .filter((day) => day.date === activity.today || day.rows.length > 0);
  const page = days.slice(0, DAYS_PER_PAGE);
  let earlier: LocalDate | undefined;
  if (days.length > DAYS_PER_PAGE) {
    earlier = page.at(-1)?.date;
  }
  return { days: page, earlier };
}

export type { LogDay, LogFilter, LogPage, LogRow };
export { DAYS_PER_PAGE, LOG_FILTER, LOG_FILTERS, logDayId, logPage };
