"use client";

import { type JSX, useCallback, useState } from "react";
import { dayOfMonth, weekdayOf } from "@/components/calendar-days.ts";
import { TallyAmountForm } from "@/components/tally-amount-form.tsx";
import { Button } from "@/components/ui/button.tsx";
import type { LocalDate } from "@/streaks/streaks.ts";
import {
  formatAmount,
  plainAmount,
  TALLY_DAYS,
  type Tally,
  type TallyChanges,
  tallyDays,
} from "@/tallies/tally.ts";
import { TALLIES_COPY } from "@/ui/copy/tallies.ts";

// How many heights a day's bar can have, past none.
const BAR_LEVELS = 8;
const BAR_HEIGHTS = [
  "h-0",
  "h-1/8",
  "h-1/4",
  "h-3/8",
  "h-1/2",
  "h-5/8",
  "h-3/4",
  "h-7/8",
  "h-full",
];

// A day's bar height, from 0 to BAR_LEVELS, by its total's size against
// the largest of the days shown.
function barLevel(total: string, largest: number): number {
  const size = Math.abs(Number(total));
  if (size === 0 || largest === 0) {
    return 0;
  }
  return Math.max(1, Math.round((size / largest) * BAR_LEVELS));
}

function signOf(total: string): "negative" | "positive" {
  if (Number(total) < 0) {
    return "negative";
  }
  return "positive";
}

// A tally's counter card: today's total, a bar for each of its last seven
// days, its total over every day, Increment, which adds to today's total,
// and Edit today, which sets it.
function TallyCard({
  tally,
  today,
  changes,
  busy,
}: {
  readonly tally: Tally;
  readonly today: LocalDate;
  readonly changes: TallyChanges;
  readonly busy: boolean;
}): JSX.Element {
  // The form open, with the amount a refused save left in it.
  const [open, setOpen] = useState<
    | { readonly form: "increment" | "edit"; readonly amount?: string }
    | undefined
  >();
  const increment = useCallback((): void => {
    setOpen({ form: "increment" });
  }, []);
  const edit = useCallback((): void => {
    setOpen({ form: "edit" });
  }, []);
  const close = useCallback((): void => {
    setOpen(undefined);
  }, []);
  const add = useCallback(
    (amount: string): void => {
      changes.increment(amount, () => {
        setOpen({ form: "increment", amount });
      });
    },
    [changes],
  );
  const setToday = useCallback(
    (total: string): void => {
      changes.setToday(total, () => {
        setOpen({ form: "edit", amount: total });
      });
    },
    [changes],
  );
  const days = tallyDays(tally, today, TALLY_DAYS);
  const todayTotal = days.at(-1)?.total ?? "0";
  const largest = Math.max(...days.map(({ total }) => Math.abs(Number(total))));
  let controls = (
    <span className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={increment} disabled={busy}>
        {TALLIES_COPY.increment}
      </Button>
      <Button variant="quiet" onClick={edit} disabled={busy}>
        {TALLIES_COPY.editToday}
      </Button>
    </span>
  );
  if (open?.form === "increment") {
    controls = (
      <TallyAmountForm
        label={TALLIES_COPY.incrementBy(tally.text)}
        submit={TALLIES_COPY.add}
        initial={open.amount ?? ""}
        disabled={busy}
        onSave={add}
        onClose={close}
      />
    );
  }
  if (open?.form === "edit") {
    controls = (
      <TallyAmountForm
        label={TALLIES_COPY.todayTotal(tally.text)}
        submit={TALLIES_COPY.save}
        initial={open.amount ?? plainAmount(todayTotal)}
        disabled={busy}
        onSave={setToday}
        onClose={close}
      />
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <span className="flex flex-wrap items-baseline gap-2">
        <span className="wrap-anywhere font-semibold text-3xl tabular-nums leading-none">
          {formatAmount(todayTotal)}
        </span>
        <span className="text-muted text-xs">{TALLIES_COPY.today}</span>
      </span>
      <ol
        className="m-0 flex h-12 list-none items-end gap-1 p-0"
        aria-label={TALLIES_COPY.recentDays}
      >
        {days.map(({ date, total }) => (
          <li
            key={date}
            className="group/day flex h-full flex-1 flex-col justify-end"
            data-today={date === today}
          >
            <span
              className={`block min-h-0.5 rounded-t-bar bg-line/30 data-[sign=negative]:bg-danger not-data-zero:data-[sign=positive]:bg-primary group-data-[today=true]/day:outline-2 group-data-[today=true]/day:outline-primary group-data-[today=true]/day:outline-offset-1 ${BAR_HEIGHTS[barLevel(total, largest)] ?? "h-0"}`}
              data-zero={Number(total) === 0 || undefined}
              data-sign={signOf(total)}
              aria-hidden="true"
            />
            <span className="sr-only">
              {TALLIES_COPY.day(
                weekdayOf(date),
                dayOfMonth(date),
                formatAmount(total),
              )}
            </span>
          </li>
        ))}
      </ol>
      <span className="flex items-baseline justify-between gap-2 border-line/40 border-t pt-2 tabular-nums">
        <span className="text-muted text-xs">{TALLIES_COPY.total}</span>
        <strong>{formatAmount(tally.sum)}</strong>
      </span>
      {controls}
    </div>
  );
}

export { TallyCard };
