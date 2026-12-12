"use client";

import Link from "next/link";
import { type JSX, useEffect, useId } from "react";
import { systemNowMs } from "@/clock.ts";
import { rememberDurations } from "@/components/timer/remembered-durations.ts";
import { TIMER_STAGE_CLASSES } from "@/components/timer/timer-classes.ts";
import { TimerDial } from "@/components/timer/timer-dial.tsx";
import { TimerHourglass } from "@/components/timer/timer-hourglass.tsx";
import {
  currentSprintWords,
  useSprintWords,
} from "@/components/timer/use-sprint-words.ts";
import { useTimerNow } from "@/components/timer/use-timer-now.ts";
import { useTimerSounds } from "@/components/timer/use-timer-sounds.ts";
import { Button } from "@/components/ui/button.tsx";
import { Notice } from "@/components/ui/form-message.tsx";
import { ProgressArc } from "@/components/ui/progress-arc.tsx";
import { Heading } from "@/components/ui/typography.tsx";
import type { QuestId, UserId } from "@/ids.ts";
import {
  formatRemaining,
  TIMER_PATH,
  type TimerPhase,
  type TimerSchedule,
} from "@/timer/schedule.ts";
import type { FollowedTimer, SprintWords } from "@/timer/sprints.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

// The ring's centre in the face's view. Each appearance sets the ring's
// radius and stroke in CSS; this radius is the first appearance's.
const RING_CENTRE = 210;
const RING_RADIUS = 173;
const MS_PER_HOUR = 3_600_000;
const FACE_CLASSES =
  "timer-face @container relative grid aspect-(--timer-face-ratio) min-h-(--timer-face-height) w-timer-face grid-cols-timer-face place-items-center gap-2.5 p-(--timer-face-padding) has-[.timer-sprint-words]:mb-(--timer-words-height) timer-in-quest:gap-0 timer-viewport:timer-face-container timer-viewport:timer-page-dimensions timer-viewport:mb-(--timer-page-footer) timer-viewport:min-h-0 timer-viewport:w-timer-page-face timer-viewport:max-w-full timer-viewport:flex-none timer-viewport:grid-cols-timer-page timer-viewport:gap-(--timer-page-gap) timer-viewport:p-0 timer-viewport:has-[.timer-sprint-words]:timer-face-sprint-line timer-viewport:has-[.timer-sprint-words]:mb-(--timer-page-footer) timer-viewport:timer-viewport-compact:timer-face-column timer-dial-viewport:timer-face-column timer-dial-viewport:timer-face-dial-width";

// The appearance chooses an hourglass or dial. Both illustrations follow
// the same phase; the shared name and countdown provide its accessible text.
function TimerFace({
  phase,
  upcoming,
  words,
}: {
  readonly words: number | undefined;
  readonly upcoming?: number | undefined;
  readonly phase: Extract<TimerPhase, { kind: "work" | "break" }>;
}): JSX.Element {
  const giltId = useId();
  let arc = "";
  if (phase.kind === "break") {
    arc = "stroke-accent";
  }
  let next = TIMER_COPY.next("break");
  if (phase.kind === "break") {
    next = TIMER_COPY.next("work");
  }
  if (upcoming !== undefined) {
    next = TIMER_COPY.nextWithMinutes(next, upcoming);
  }
  let sprint: string | undefined;
  if (words !== undefined) {
    sprint = TIMER_COPY.sprintWords(words);
    if (phase.kind === "work") {
      sprint = TIMER_COPY.thisSprint(words);
    }
  }
  return (
    <div className={FACE_CLASSES}>
      <TimerHourglass elapsedFraction={phase.elapsedFraction} />
      <svg
        aria-hidden="true"
        className="timer-ring display-(--timer-ring-display) absolute inset-0 timer-in-quest:col-start-1 timer-in-quest:row-start-1 size-full"
        viewBox="0 0 420 420"
      >
        <defs>
          <pattern
            id={giltId}
            width="12"
            height="12"
            patternUnits="userSpaceOnUse"
          >
            <rect className="fill-(--timer-arc)" width="12" height="12" />
            <path
              className="fill-none stroke-background"
              strokeWidth="0.7"
              opacity="var(--timer-hatch-opacity)"
              d="M0 0 12 12M-6 6l12 12M6-6l12 12"
            />
          </pattern>
        </defs>
        <TimerDial elapsedFraction={phase.elapsedFraction} />
        <ProgressArc
          arcClassName={`svg-radius-timer-progress stroke-(length:--timer-stroke) ${arc}`}
          trackClassName="svg-radius-timer-progress stroke-(length:--timer-stroke) stroke-(--timer-track) opacity-20"
          centre={RING_CENTRE}
          fraction={phase.elapsedFraction}
          paint={`url(#${giltId})`}
          radius={RING_RADIUS}
        />
      </svg>
      <div className="flex timer-in-quest:max-w-full flex-col justify-self-stretch align-timer-readout timer-viewport:align-timer-page-readout">
        <div className="relative">
          <h2 className="position-(--timer-phase-position) text-(length:--timer-phase-size) inset-x-0 bottom-full font-normal font-timer-phase timer-viewport:text-timer-page-phase leading-timer-phase">
            {TIMER_COPY.phase(phase.kind)}
          </h2>
          <p
            aria-label={TIMER_COPY.remainingLabel}
            className="text-(length:--timer-number-size) font-medium font-timer-numeral timer-viewport:text-timer-page-number lining-nums tabular-nums leading-timer-countdown tracking-tighter data-[hours=true]:text-timer-hours timer-viewport:data-[hours=true]:text-timer-page-hours"
            data-hours={phase.remainingMs >= MS_PER_HOUR}
            role="timer"
          >
            {formatRemaining(phase.remainingMs)}
          </p>
        </div>
        {sprint !== undefined && (
          <p className="timer-sprint-words position-(--timer-words-position) inset-x-0 top-(--timer-next-offset) mt-1 font-semibold text-sm tabular-nums">
            {sprint}
          </p>
        )}
        <p className="position-(--timer-next-position) before:display-(--timer-next-rule) timer-in-quest:inset-x-0 top-(--timer-next-offset) mt-(--timer-next-margin) timer-in-quest:mt-2 pt-(--timer-next-padding) font-timer-next text-foreground text-sm timer-in-quest:text-align-timer-panel tracking-timer-next before:absolute timer-viewport:timer-viewport-compact:before:start-timer-next-rule before:top-0 before:w-12 before:border-line before:border-t max-timer-hourglass:before:start-timer-next-rule [.timer-sprint-words+&]:top-timer-next-after-words">
          {next}
        </p>
      </div>
    </div>
  );
}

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

function SprintList({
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
      className="mt-(--timer-sprints-room) w-full max-w-80 border-line/50 border-t pt-3 text-sm tabular-nums"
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

interface SprintScope {
  readonly account: UserId;
  readonly history: readonly FollowedTimer[];
  readonly questId?: QuestId | undefined;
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
  sprintScope,
}: {
  readonly schedule: TimerSchedule;
  readonly showNextDuration?: boolean;
  readonly sprintScope?: SprintScope | undefined;
  // The current time in milliseconds since the epoch.
  readonly clock?: () => number;
}): JSX.Element {
  const timer = useTimerNow(schedule, clock);
  const now = timer?.now;
  const phase = timer?.phase;
  useTimerSounds(schedule, now, phase);
  const words = useSprintWords(
    sprintScope?.account,
    sprintScope?.history,
    sprintScope?.questId,
  );
  const { workMinutes, breakMinutes } = schedule;

  useEffect(() => {
    rememberDurations({ workMinutes, breakMinutes });
  }, [workMinutes, breakMinutes]);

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
    >
      {phase === undefined && (
        <div aria-hidden="true" className={FACE_CLASSES} />
      )}
      {phase !== undefined && (
        <TimerFace
          phase={phase}
          upcoming={upcoming}
          words={currentSprintWords(words, schedule, now)}
        />
      )}
      {words !== undefined && <SprintList words={words} />}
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
      <Button asChild={true}>
        <Link href={TIMER_PATH}>{TIMER_COPY.invalidAction}</Link>
      </Button>
    </div>
  );
}

export { InvalidTimer, TimerDisplay, TimerFace };
