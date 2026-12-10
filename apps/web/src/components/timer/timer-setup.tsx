"use client";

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
  parseTimerDurations,
  type TimerDurations,
  type TimerSchedule,
  timerPath,
} from "@/timer/schedule.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

// The lengths, as a duration selector's options.
function minuteOptions(
  lengths: readonly number[],
): { value: number; label: string }[] {
  return lengths.map((minutes) => ({
    value: minutes,
    label: TIMER_COPY.minutes(minutes),
  }));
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
  const [chosen, setChosen] = useState<TimerDurations | undefined>();
  const durations = chosen ?? remembered;
  const startHintId = useId();
  const globalHintId = useId();

  const changeWork = useCallback(
    (value: string): void => {
      setChosen(
        parseTimerDurations({ ...durations, workMinutes: Number(value) }),
      );
    },
    [durations],
  );
  const changeBreak = useCallback(
    (value: string): void => {
      setChosen(
        parseTimerDurations({ ...durations, breakMinutes: Number(value) }),
      );
    },
    [durations],
  );
  const start = useCallback((): void => {
    onStart({ ...durations, startMs: clock() });
  }, [durations, clock, onStart]);
  const joinGlobal = useCallback((): void => {
    onJoinGlobal?.({ ...durations, startMs: GLOBAL_START_MS });
  }, [onJoinGlobal, durations]);

  let fieldLayout = "grid gap-4";
  if (onJoinGlobal !== undefined) {
    fieldLayout += " sm:grid-cols-2";
  }
  const fields = (
    <div className={fieldLayout}>
      <SelectField
        label={TIMER_COPY.workLabel}
        onValueChange={changeWork}
        value={durations.workMinutes}
        options={minuteOptions(menuMinutes("work", remembered.workMinutes))}
      />
      <SelectField
        label={TIMER_COPY.breakLabel}
        onValueChange={changeBreak}
        value={durations.breakMinutes}
        options={minuteOptions(menuMinutes("break", remembered.breakMinutes))}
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
        <Button onClick={start}>{label}</Button>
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
          <Button aria-describedby={startHintId} onClick={start}>
            {TIMER_COPY.start}
          </Button>
          <p className="field-hint" id={startHintId}>
            {TIMER_COPY.startHint}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Button
            aria-describedby={globalHintId}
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
