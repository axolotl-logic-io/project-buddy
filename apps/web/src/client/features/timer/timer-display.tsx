"use client";

import Link from "next/link";
import { type JSX, useEffect } from "react";
import { useAccountTimer } from "@/client/features/timer/account-timer-context.ts";
import { rememberDurations } from "@/client/features/timer/remembered-durations.ts";
import { TimerFace } from "@/client/features/timer/timer-face.tsx";
import {
  currentSprintWords,
  useSprintWords,
} from "@/client/features/timer/use-sprint-words.ts";
import { useTimerNow } from "@/client/features/timer/use-timer-now.ts";
import { useTimerSounds } from "@/client/features/timer/use-timer-sounds.ts";
import { systemNowMs } from "@/shared/domain/clock.ts";
import type { GrimoireId } from "@/shared/domain/ids.ts";
import {
  TIMER_SETUP_PATH,
  type TimerSchedule,
} from "@/shared/domain/timer/schedule.ts";
import {
  type SprintWords,
  sameSchedule,
} from "@/shared/domain/timer/sprints.ts";
import { TIMER_COPY } from "@/shared/presentation/copy/timer.ts";
import {
  TIMER_FACE_CLASSES,
  TIMER_STAGE_CLASSES,
} from "@/shared/presentation/timer/timer-classes.ts";
import { buttonAppearance } from "@/shared/presentation/ui/button-appearance.ts";
import { Notice } from "@/shared/presentation/ui/form-message.tsx";
import { Heading } from "@/shared/presentation/ui/typography.tsx";

const SPRINT_CLOCKS = new Map<string, Intl.DateTimeFormat>();

function sprintClock(timeZone: string): Intl.DateTimeFormat {
  const cached = SPRINT_CLOCKS.get(timeZone);
  if (cached !== undefined) {
    return cached;
  }
  const clock = new Intl.DateTimeFormat("en", {
    timeZone,
    hour: "numeric",
    minute: "numeric",
  });
  SPRINT_CLOCKS.set(timeZone, clock);
  return clock;
}

function SprintPassage({
  words,
}: {
  readonly words: SprintWords;
}): JSX.Element | null {
  const today = words.sprints.filter(({ writtenToday }) => writtenToday);
  if (today.length === 0) {
    return null;
  }
  const time = sprintClock(words.timeZone);
  return (
    <section
      className="timer-dial:mt-9 timer-in-panel:timer-dial:mt-6 w-full max-w-80 border-line/50 border-t pt-3 text-sm tabular-nums"
      aria-label={TIMER_COPY.sprintsToday}
    >
      <h3 className="font-semibold">{TIMER_COPY.sprintsToday}</h3>
      <ol>
        {today.map(({ startMs, schedule, words: total }) => (
          <li
            className="flex flex-wrap justify-between gap-2 border-line/50 border-b py-1"
            key={`${schedule.startMs}/${schedule.workMinutes}/${schedule.breakMinutes}/${startMs}`}
          >
            <time dateTime={new Date(startMs).toISOString()}>
              {time.format(startMs)}
            </time>
            <span>{TIMER_COPY.sprintWords(total)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

// A running timer: the schedule's current phase, the time left of it and
// its progress, kept to the browser's clock. Timer preferences are in the trail band (timer-trail-tools.tsx). It
// plays the timer's sound as each period begins, and remembers the
// schedule's durations for setup in this tab. A schedule that hasn't
// started yet shows no countdown.
function TimerDisplay({
  schedule,
  clock = systemNowMs,
  showNextDuration = false,
  questId,
  shared = false,
}: {
  readonly schedule: TimerSchedule;
  readonly shared?: boolean;
  readonly showNextDuration?: boolean;
  readonly questId?: GrimoireId | undefined;
  // The current time in milliseconds since the epoch.
  readonly clock?: () => number;
}): JSX.Element {
  const current = useAccountTimer();
  let accountTimer: typeof current;
  if (
    shared === false &&
    current?.schedule !== undefined &&
    sameSchedule(current.schedule, schedule)
  ) {
    accountTimer = current;
  }
  const timer = useTimerNow(schedule, clock);
  const now = timer?.now;
  const phase = timer?.phase;
  let soundTime = now;
  if (current?.schedule !== undefined) {
    soundTime = undefined;
  }
  useTimerSounds(schedule, soundTime, phase);
  const words = useSprintWords(
    accountTimer?.account,
    accountTimer?.history,
    questId,
  );
  const { workMinutes, breakMinutes } = schedule;

  useEffect(() => {
    if (shared === false) {
      rememberDurations({ workMinutes, breakMinutes });
    }
  }, [shared, workMinutes, breakMinutes]);

  if (phase?.kind === "not-started") {
    return <InvalidTimer />;
  }
  let upcoming: number | undefined;
  if (showNextDuration === true && phase !== undefined) {
    upcoming = breakMinutes;
    if (phase.kind === "break") {
      upcoming = workMinutes;
    }
  }
  return (
    <section
      aria-label={TIMER_COPY.displayLabel}
      className={TIMER_STAGE_CLASSES}
      data-timer-stage=""
    >
      {phase === undefined && (
        <div aria-hidden="true" className={TIMER_FACE_CLASSES} />
      )}
      {phase !== undefined && (
        <TimerFace
          phase={phase}
          reserveSprintSpace={accountTimer !== undefined}
          upcoming={upcoming}
          words={currentSprintWords(words, schedule, now)}
        />
      )}
      {words !== undefined && <SprintPassage words={words} />}
      <p className="sr-only" role="status">
        {phase !== undefined && TIMER_COPY.phaseStarted(phase.kind)}
      </p>
    </section>
  );
}

// What a timer link shows when it names no schedule the site can show:
// why, and the way to set up a timer.
function InvalidTimer(): JSX.Element {
  return (
    <div className="flex flex-col items-start gap-4">
      <Heading>{TIMER_COPY.invalidHeading}</Heading>
      <Notice>{TIMER_COPY.invalid}</Notice>
      <Link href={TIMER_SETUP_PATH} {...buttonAppearance({})}>
        {TIMER_COPY.invalidAction}
      </Link>
    </div>
  );
}

export { InvalidTimer, TimerDisplay };
