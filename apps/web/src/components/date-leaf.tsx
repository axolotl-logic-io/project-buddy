import type { JSX } from "react";
import type { DayWords } from "@/components/date-words.ts";

// A date's tear-off calendar leaf: its month over its day of the month. A
// past date's leaf is muted. Give it a name when it conveys the day on
// its own, such as on Home.
function DateLeaf({
  words,
  label,
}: {
  readonly label?: string;
  readonly words: Pick<DayWords, "month" | "dayOfMonth" | "past">;
}): JSX.Element {
  return (
    <span
      className="date-leaf"
      data-past={words.past}
      role="img"
      aria-label={label}
      aria-hidden={label === undefined || undefined}
    >
      <span className="date-leaf-month">{words.month}</span>
      <span className="date-leaf-day">{words.dayOfMonth}</span>
    </span>
  );
}

export { DateLeaf };
