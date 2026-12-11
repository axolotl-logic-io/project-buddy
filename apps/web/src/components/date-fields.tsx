"use client";

import type { JSX, ReactElement } from "react";
import { DateCalendar } from "@/components/date-calendar.tsx";
import { DateLeaf } from "@/components/date-leaf.tsx";
import { dayWords } from "@/components/date-words.ts";
import type { LocalDate } from "@/streaks/streaks.ts";

// The date's text, the calendar for choosing its day, and the chosen day in
// words. The text can be a field when the surrounding form lets it change.
function DateFields({
  text,
  label,
  day,
  today,
  onChoose,
}: {
  readonly text: string | ReactElement;
  readonly label: string;
  readonly day: LocalDate;
  readonly today: LocalDate;
  readonly onChoose: (day: LocalDate) => void;
}): JSX.Element {
  const words = dayWords(day, today);
  let entry: ReactElement;
  if (typeof text === "string") {
    entry = <p className="wrap-anywhere font-semibold">{text}</p>;
  } else {
    entry = text;
  }
  return (
    <>
      {entry}
      <DateCalendar
        label={label}
        chosen={day}
        today={today}
        onChoose={onChoose}
      />
      <p className="flex min-w-0 items-center gap-3 text-muted text-sm">
        <DateLeaf words={words} />
        <span className="grid min-w-0">
          <strong className="text-foreground">{words.name}</strong>
          <span>{words.countdown}</span>
        </span>
      </p>
    </>
  );
}

export { DateFields };
