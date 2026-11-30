import type { JSX } from "react";
import type { DayWords } from "@/components/date-words.ts";

// A date's tear-off calendar leaf: its month over its day of the month. A
// past date's leaf is muted. It shows the day; the words around it say it.
function DateLeaf({
  words,
}: {
  readonly words: Pick<DayWords, "month" | "dayOfMonth" | "past">;
}): JSX.Element {
  return (
    <span className="date-leaf" data-past={words.past} aria-hidden={true}>
      <span className="date-leaf-month">{words.month}</span>
      <span className="date-leaf-day">{words.dayOfMonth}</span>
    </span>
  );
}

export { DateLeaf };
