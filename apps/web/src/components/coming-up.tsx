import Link from "next/link";
import { type JSX, useId } from "react";
import { ComingDateAdd } from "@/components/coming-date-add.tsx";
import { DateLeaf } from "@/components/date-leaf.tsx";
import { dayWords } from "@/components/date-words.ts";
import { Card } from "@/components/ui/card.tsx";
import type { ComingDate, DateLists } from "@/lists/date-store.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";

const COPY: typeof DATES_COPY.home = DATES_COPY.home;

// One date on Home: its leaf, its text and, under the text, how far off it
// is and its quest's name, which links to the quest. A date on today is
// washed and its text bold.
function ComingDateRow({ date }: { readonly date: ComingDate }): JSX.Element {
  const words = dayWords(date.day, date.today);
  return (
    <li
      className="coming-date"
      data-today={words.today}
      aria-label={COPY.row(date.text, words.name, date.quest.name)}
    >
      <DateLeaf words={words} label={words.name} />
      <span className="coming-date-body">
        <span className="coming-date-text">{date.text}</span>
        <span className="date-when">
          <span>{COPY.before(words.countdown)}</span>
          <Link className="coming-date-quest" href={`/quests/${date.quest.id}`}>
            {date.quest.name}
          </Link>
        </span>
      </span>
    </li>
  );
}

// Home's Coming Up (use-cases/home.md, use_case_home_dates): every date of
// today or later in the Active quests open to the user, in one timeline in
// day order, or how to make a Dates list when there is none; then the row
// that adds a date to one of their Dates lists.
function ComingUp({
  dates,
  lists,
}: {
  readonly dates: readonly ComingDate[];
  readonly lists: DateLists;
}): JSX.Element {
  const headingId = useId();
  let body = <p className="text-muted text-sm">{COPY.empty}</p>;
  if (dates.length > 0) {
    body = (
      <ul className="coming-dates" aria-labelledby={headingId}>
        {dates.map((date) => (
          <ComingDateRow key={date.id} date={date} />
        ))}
      </ul>
    );
  }
  return (
    <Card aria-labelledby={headingId} className="streak-panel">
      <h2 className="section-heading" id={headingId}>
        {COPY.heading}
      </h2>
      {body}
      <ComingDateAdd dates={dates} lists={lists} />
    </Card>
  );
}

export { ComingUp };
