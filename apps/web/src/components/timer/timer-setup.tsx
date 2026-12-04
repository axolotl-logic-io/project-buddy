"use client";

import { useRouter } from "next/navigation";
import {
  type ChangeEvent,
  type JSX,
  startTransition,
  useCallback,
  useEffect,
  useId,
  useState,
} from "react";
import { systemNowMs } from "@/clock.ts";
import type { Breadcrumb } from "@/components/breadcrumb.ts";
import { useShowPage } from "@/components/pending-page-context.ts";
import { followTimer } from "@/components/timer/followed-timers.ts";
import { useRememberedDurations } from "@/components/timer/remembered-durations.ts";
import { TimerDisplay } from "@/components/timer/timer-display.tsx";
import { TimerTrailTools } from "@/components/timer/timer-trail-tools.tsx";
import { Button } from "@/components/ui/button.tsx";
import { SelectField } from "@/components/ui/field.tsx";
import { TimerFrame } from "@/components/ui/page-frame.tsx";
import { useSettling } from "@/components/use-hydrated.ts";
import type { UserId } from "@/ids.ts";
import {
  GLOBAL_START_MS,
  menuMinutes,
  parseTimerDurations,
  TIMER_PATH,
  type TimerDurations,
  type TimerSchedule,
  timerPath,
} from "@/timer/schedule.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

// The lengths, as a duration selector's options.
function minuteOptions(lengths: readonly number[]): JSX.Element[] {
  return lengths.map((minutes) => (
    <option key={minutes} value={minutes}>
      {TIMER_COPY.minutes(minutes)}
    </option>
  ));
}

// A timer link's trail, from the Timer's own: the Timer, then the
// schedule, with its tools. Who else follows it shows once the server's
// page arrives.
function timerTrail(
  schedule: TimerSchedule,
): (current: readonly Breadcrumb[]) => readonly Breadcrumb[] {
  return (current: readonly Breadcrumb[]): readonly Breadcrumb[] => [
    ...current.slice(0, -1),
    { label: TIMER_COPY.heading, href: TIMER_PATH },
    {
      label: TIMER_COPY.scheduleName(
        schedule.workMinutes,
        schedule.breakMinutes,
      ),
      action: <TimerTrailTools schedule={schedule} signedIn={false} />,
    },
  ];
}

// The standalone Timer opens a link, whose running timer shows at once,
// from the schedule, while its page loads. A quest runs the same schedule
// in place.
function TimerSetup({
  account,
  clock = systemNowMs,
}: {
  readonly account?: UserId | undefined;
  readonly clock?: () => number;
}): JSX.Element {
  const router = useRouter();
  const showPage = useShowPage();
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
      startTransition(() => {
        showPage({
          trail: timerTrail(schedule),
          main: (
            <TimerFrame>
              <div className="workspace-content">
                <TimerDisplay clock={clock} schedule={schedule} />
              </div>
            </TimerFrame>
          ),
        });
        router.push(timerPath(schedule));
      });
    },
    [account, clock, router, showPage],
  );
  return <TimerSettings onStart={open} onJoinGlobal={open} clock={clock} />;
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
    (event: ChangeEvent<HTMLSelectElement>): void => {
      const { value } = event.currentTarget;
      setChosen(
        parseTimerDurations({ ...durations, workMinutes: Number(value) }),
      );
    },
    [durations],
  );
  const changeBreak = useCallback(
    (event: ChangeEvent<HTMLSelectElement>): void => {
      const { value } = event.currentTarget;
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
        onChange={changeWork}
        value={durations.workMinutes}
      >
        {minuteOptions(menuMinutes("work", remembered.workMinutes))}
      </SelectField>
      <SelectField
        label={TIMER_COPY.breakLabel}
        onChange={changeBreak}
        value={durations.breakMinutes}
      >
        {minuteOptions(menuMinutes("break", remembered.breakMinutes))}
      </SelectField>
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
