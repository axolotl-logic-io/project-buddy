"use client";

import { Combobox } from "@base-ui/react/combobox";
import { useRouter } from "next/navigation";
import { type JSX, useCallback, useEffect, useId, useState } from "react";
import { systemNowMs } from "@/clock.ts";
import { followTimer } from "@/components/timer/followed-timers.ts";
import { useRememberedDurations } from "@/components/timer/remembered-durations.ts";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { SelectField } from "@/components/ui/field.tsx";
import { useSettling } from "@/components/use-hydrated.ts";
import type { UserId } from "@/ids.ts";
import {
  GLOBAL_START_MS,
  menuMinutes,
  parseTimerMinutes,
  type TimerSchedule,
  timerPath,
} from "@/timer/schedule.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

function validMinutes(value: number | string): number | undefined {
  if (typeof value === "number") {
    return value;
  }
  return parseTimerMinutes(value);
}

function TimerLengthField({
  period,
  label,
  value,
  minutes,
  remembered,
  onChange,
}: {
  readonly period: "work" | "break";
  readonly label: string;
  readonly value: number | string;
  readonly minutes: number | undefined;
  readonly remembered: number;
  readonly onChange: (value: number | string) => void;
}): JSX.Element {
  const options = menuMinutes(period, remembered, minutes ?? remembered).map(
    (length) => ({ value: length, label: TIMER_COPY.minutes(length) }),
  );
  const { contains } = Combobox.useFilter();
  const filter = useCallback(
    (
      option: { readonly label: string; readonly value: string | number },
      query: string,
    ): boolean =>
      contains(option.label, query) ||
      option.value === parseTimerMinutes(query),
    [contains],
  );
  let inputValue = String(value);
  if (typeof value === "number") {
    inputValue = TIMER_COPY.minutes(value);
  }
  const choose = useCallback(
    (option: string): void => {
      onChange(Number(option));
    },
    [onChange],
  );
  return (
    <SelectField
      autoHighlight={true}
      label={label}
      hint={TIMER_COPY.minutesHint}
      value={minutes ?? null}
      options={options}
      inputValue={inputValue}
      filter={filter}
      onInputValueChange={onChange}
      onValueChange={choose}
    />
  );
}

function TimerSetup({
  account,
  clock = systemNowMs,
}: {
  readonly account?: UserId | undefined;
  readonly clock?: () => number;
}): JSX.Element {
  const router = useRouter();
  useEffect(() => {
    if (account !== undefined) {
      followTimer(account, undefined, clock());
    }
  }, [account, clock]);
  const open = useCallback(
    (schedule: TimerSchedule): void => {
      if (account !== undefined && schedule.startMs === GLOBAL_START_MS) {
        followTimer(account, schedule, clock());
      }
      router.push(timerPath(schedule));
    },
    [account, clock, router],
  );
  return (
    <Card as="div">
      <TimerSettings onStart={open} onJoinGlobal={open} clock={clock} />
    </Card>
  );
}

function TimerSettings({
  clock = systemNowMs,
  onStart,
  onJoinGlobal,
  running = false,
}: {
  readonly clock?: () => number;
  readonly onStart: (schedule: TimerSchedule) => void;
  readonly onJoinGlobal?: (schedule: TimerSchedule) => void;
  readonly running?: boolean;
}): JSX.Element {
  const remembered = useRememberedDurations();
  // The lengths this browser remembers show once hydrated.
  const settling = useSettling();
  const [work, setWork] = useState<number | string | undefined>(undefined);
  const [breakLength, setBreakLength] = useState<number | string | undefined>(
    undefined,
  );
  const workValue = work ?? remembered.workMinutes;
  const breakValue = breakLength ?? remembered.breakMinutes;
  const workMinutes = validMinutes(workValue);
  const breakMinutes = validMinutes(breakValue);
  const canStart = workMinutes !== undefined && breakMinutes !== undefined;
  const startHintId = useId();
  const globalHintId = useId();

  const start = useCallback((): void => {
    if (canStart) {
      onStart({ workMinutes, breakMinutes, startMs: clock() });
    }
  }, [canStart, workMinutes, breakMinutes, clock, onStart]);
  const joinGlobal = useCallback((): void => {
    if (canStart) {
      onJoinGlobal?.({ workMinutes, breakMinutes, startMs: GLOBAL_START_MS });
    }
  }, [canStart, onJoinGlobal, workMinutes, breakMinutes]);

  let fieldLayout = "grid gap-4";
  if (onJoinGlobal !== undefined) {
    fieldLayout += " sm:grid-cols-2";
  }
  const fields = (
    <div className={fieldLayout}>
      <TimerLengthField
        period="work"
        label={TIMER_COPY.workLabel}
        onChange={setWork}
        value={workValue}
        minutes={workMinutes}
        remembered={remembered.workMinutes}
      />
      <TimerLengthField
        period="break"
        label={TIMER_COPY.breakLabel}
        onChange={setBreakLength}
        value={breakValue}
        minutes={breakMinutes}
        remembered={remembered.breakMinutes}
      />
    </div>
  );
  if (onJoinGlobal === undefined) {
    let label: string = TIMER_COPY.start;
    if (running === true) {
      label = TIMER_COPY.startAgain;
    }
    return (
      <div className="flex flex-col gap-3">
        {fields}
        <Button disabled={!canStart} onClick={start}>
          {label}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5" data-settling={settling}>
      {fields}
      <div className="ornamented-divider" aria-hidden="true">
        <span className="ornament" data-ornament="divider" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Button
            aria-describedby={startHintId}
            disabled={!canStart}
            onClick={start}
          >
            {TIMER_COPY.start}
          </Button>
          <p className="field-hint" id={startHintId}>
            {TIMER_COPY.startHint}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Button
            aria-describedby={globalHintId}
            disabled={!canStart}
            onClick={joinGlobal}
            variant="secondary"
          >
            {TIMER_COPY.joinGlobal}
          </Button>
          <p className="field-hint" id={globalHintId}>
            {TIMER_COPY.joinGlobalHint}
          </p>
        </div>
      </div>
    </div>
  );
}

export { TimerSettings, TimerSetup };
