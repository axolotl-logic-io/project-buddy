// A quest's day starts at midnight in its owner's time zone (users.
// time_zone), for every member alike, and so do its weeks, from Monday, and
// its months. Nothing runs at midnight: a recurring task stays checked off
// only in the day, week or month, by its cadence, that holds the date it
// was checked off (list_items.checked_off_on), so each read after that
// period finds it unchecked. Its check-off events stay, and give its
// streak.
//
// Reading the owner's time zone is a read across users that owner-scope
// allows: it names no one and reaches nothing else of the owner's.

import { getTableColumns, type SQL, sql } from "drizzle-orm";
import { databaseInstant } from "@/db/database-clock.ts";
import { listItems } from "@/db/tables/lists.ts";

// The date of a timestamptz in the quest owner's time zone.
function dateInTimeZone(instant: SQL, timeZone: SQL): SQL<string> {
  return sql<string>`(${instant} at time zone ${timeZone})::date`;
}

// The date at an instant, a Postgres timestamptz, as a Postgres date in the
// time zone of the owner of the quest of the list_items row the query reads
// or writes. The outer column is written in full so it stays a correlated
// subquery.
function questDateAt(instant: SQL): SQL<string> {
  return sql<string>`(
  select ${dateInTimeZone(instant, sql`owner.time_zone`)}
  from quests as owned
  join users as owner on owner.id = owned.user_id
  where owned.id = "list_items"."quest_id"
)`;
}

// Today's date by the database's clock, as questDateAt gives it.
const QUEST_TODAY: SQL<string> = questDateAt(databaseInstant());

// Today's date by the database's clock in the time zone of the owner of
// the quest, for a row that isn't written yet.
function questTodayOf(questId: string, now?: Date): SQL<string> {
  return sql<string>`(
  select ${dateInTimeZone(databaseInstant(now), sql`owner.time_zone`)}
  from quests as owned
  join users as owner on owner.id = owned.user_id
  where owned.id = ${questId}
)`;
}

// The Postgres date_trunc field of a recurring task's period.
const PERIOD_FIELD: SQL<string> = sql<string>`(case ${listItems.cadence} when 'weekly' then 'week' when 'monthly' then 'month' else 'day' end)`;

// Whether a list item counts as checked off on a date of its quest's: a
// one-off task once checked off, and a recurring task only in the period
// it was. Postgres weeks start on Monday.
function checkedOffOnDate(date: SQL<string>): SQL<boolean> {
  return sql<boolean>`(${listItems.checkedOff} and (not ${listItems.recurring} or date_trunc(${PERIOD_FIELD}, ${listItems.checkedOffOn}::timestamp) = date_trunc(${PERIOD_FIELD}, ${date}::timestamp)))`;
}

// Whether a list item counts as checked off now, by the database's clock.
const CHECKED_OFF_NOW: SQL<boolean> = checkedOffOnDate(QUEST_TODAY);

// Whether a list item counts as checked off at the instant now.
function checkedOffAt(now: Date): SQL<boolean> {
  return checkedOffOnDate(questDateAt(databaseInstant(now)));
}

// Every list_items column, with checkedOff as it counts at some instant.
type ListItemColumns = Omit<
  ReturnType<typeof getTableColumns<typeof listItems>>,
  "checkedOff"
> & {
  readonly checkedOff: SQL<boolean>;
};

// Every list_items column, with checkedOff as it counts now, by the
// database's clock. Every write of list items selects these, so a recurring
// task checked off on an earlier day is changed as unchecked.
const LIST_ITEM_COLUMNS: ListItemColumns = {
  ...getTableColumns(listItems),
  checkedOff: CHECKED_OFF_NOW.mapWith(Boolean),
};

// Every list_items column, with checkedOff as it counts at the instant now,
// for a read of list items, so a recurring task checked off on an earlier
// day reads as unchecked.
function listItemColumnsAt(now: Date): ListItemColumns {
  return {
    ...getTableColumns(listItems),
    checkedOff: checkedOffAt(now).mapWith(Boolean),
  };
}

// The date a check-off change saves: today for a check-off, and none for
// an uncheck.
function checkedOffOn({
  checkedOff,
}: {
  readonly checkedOff: boolean;
}): SQL<string> | null {
  if (checkedOff) {
    return QUEST_TODAY;
  }
  return null;
}

export type { ListItemColumns };
export {
  CHECKED_OFF_NOW,
  checkedOffAt,
  checkedOffOn,
  dateInTimeZone,
  LIST_ITEM_COLUMNS,
  listItemColumnsAt,
  QUEST_TODAY,
  questTodayOf,
};
