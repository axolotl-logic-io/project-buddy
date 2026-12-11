"use client";

import type { JSX } from "react";
import { dayOfMonth, monthOf, weekdayOf } from "@/components/calendar-days.ts";
import { type Cadence, type LocalDate, periodOf } from "@/streaks/streaks.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";

const DATE_HEADING =
  "flex flex-col items-center self-stretch py-1 text-muted text-xs leading-tight nth-last-2:bg-period-current data-[today=true]:font-bold data-[today=true]:text-foreground";

// A date's column heading in Home's tables: its weekday and day of the
// month, or Today on the browser's own date. On a phone the weekday shrinks
// to its letter.
function DateHeading({
  date,
  today,
}: {
  readonly date: LocalDate;
  readonly today: string;
}): JSX.Element {
  const weekday = weekdayOf(date);
  let name = (
    <>
      <span className="@max-streak-table:sr-only">{weekday}</span>
      <span aria-hidden="true" className="@max-streak-table:inline hidden">
        {weekday.slice(0, 1)}
      </span>
    </>
  );
  if (date === today) {
    name = <span>{HOME_COPY.today}</span>;
  }
  return (
    <th className={DATE_HEADING} data-today={date === today} scope="col">
      {name}
      <span>{dayOfMonth(date)}</span>
    </th>
  );
}

// A period's column heading in Home's tables of streaks, by its first
// date: a day as DateHeading names it, a week by its Monday's weekday, day
// and month, and a month by its name. The period that holds the browser's
// own date stands out. On a phone a week drops its weekday, since every
// week starts on Monday.
function PeriodHeading({
  cadence,
  start,
  today,
}: {
  readonly cadence: Cadence;
  readonly start: LocalDate;
  readonly today: string;
}): JSX.Element {
  if (cadence === "daily") {
    return <DateHeading date={start} today={today} />;
  }
  const current = today !== "" && periodOf(today, cadence) === start;
  let name = <span>{monthOf(start)}</span>;
  if (cadence === "weekly") {
    name = (
      <>
        <span className="whitespace-nowrap">
          <span className="@max-streak-table:sr-only">{weekdayOf(start)} </span>
          {dayOfMonth(start)}
        </span>
        <span>{monthOf(start)}</span>
      </>
    );
  }
  return (
    <th className={DATE_HEADING} data-today={current} scope="col">
      {name}
    </th>
  );
}

export { PeriodHeading };
