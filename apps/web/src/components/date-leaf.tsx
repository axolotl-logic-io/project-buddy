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
      className="group/date-leaf flex w-10 shrink-0 flex-col overflow-hidden rounded-control border border-line bg-surface text-center"
      data-past={words.past}
      role="img"
      aria-label={label}
      aria-hidden={label === undefined || undefined}
    >
      <span className="bg-primary font-bold text-month-label text-on-primary uppercase tracking-month-label group-data-[past=true]/date-leaf:bg-muted group-data-[past=true]/date-leaf:text-surface">
        {words.month}
      </span>
      <span className="py-0.5 font-bold font-heading text-foreground text-lg leading-tight">
        {words.dayOfMonth}
      </span>
    </span>
  );
}

export { DateLeaf };
