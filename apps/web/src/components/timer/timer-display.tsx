"use client";

import Link from "next/link";
import { type JSX, useEffect, useId } from "react";
import { systemNowMs } from "@/clock.ts";
import { rememberDurations } from "@/components/timer/remembered-durations.ts";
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
import type { QuestId, UserId } from "@/ids.ts";
import {
  formatRemaining,
  TIMER_PATH,
  type TimerPhase,
  type TimerSchedule,
  timerPhaseAt,
} from "@/timer/schedule.ts";
import type { SprintWords } from "@/timer/sprints.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

// The ring's centre in the face's view. Each appearance sets the ring's
// radius and stroke in CSS; this radius is the first appearance's.
const RING_CENTRE = 210;
const RING_RADIUS = 173;
const MS_PER_HOUR = 3_600_000;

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
  let ring = "timer-ring";
  if (phase.kind === "break") {
    ring += " timer-ring-rest";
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
    <div className="timer-face">
      <TimerHourglass elapsedFraction={phase.elapsedFraction} />
      <svg aria-hidden="true" className={ring} viewBox="0 0 420 420">
        <defs>
          <pattern
            id={giltId}
            width="12"
            height="12"
            patternUnits="userSpaceOnUse"
          >
            <rect className="timer-gilt" width="12" height="12" />
            <path
              className="timer-gilt-grain"
              d="M0 0 12 12M-6 6l12 12M6-6l12 12"
            />
          </pattern>
        </defs>
        <TimerDial elapsedFraction={phase.elapsedFraction} />
        <ProgressArc
          centre={RING_CENTRE}
          fraction={phase.elapsedFraction}
          paint={`url(#${giltId})`}
          radius={RING_RADIUS}
        />
      </svg>
      <div className="timer-readout">
        <div className="timer-value">
          <h2 className="timer-phase">{TIMER_COPY.phase(phase.kind)}</h2>
          <p
            aria-label={TIMER_COPY.remainingLabel}
            className="timer-countdown"
            data-hours={phase.remainingMs >= MS_PER_HOUR}
            role="timer"
          >
            {formatRemaining(phase.remainingMs)}
          </p>
        </div>
        {sprint !== undefined && <p className="timer-sprint-words">{sprint}</p>}
        <p className="timer-next">{next}</p>
      </div>
    </div>
  );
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
  const time = new Intl.DateTimeFormat("en", {
    timeZone: words.timeZone,
    hour: "numeric",
    minute: "numeric",
  });
  return (
    <section className="timer-sprints" aria-label={TIMER_COPY.sprintsToday}>
      <h3>{TIMER_COPY.sprintsToday}</h3>
      <ol>
        {today.map(({ startMs, schedule, words: total }) => (
          <li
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
  readonly following: string;
  readonly questId?: QuestId | undefined;
}

// A running timer: the schedule's current phase, the time left of it and
// its progress, kept to the browser's clock. The count of others
// and the preferences panel are in the trail band (timer-trail-tools.tsx). It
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
  const now = useTimerNow(schedule, clock);
  useTimerSounds(schedule, now);
  const words = useSprintWords(
    sprintScope?.account,
    sprintScope?.following ?? "",
    sprintScope?.questId,
  );
  const { workMinutes, breakMinutes } = schedule;

  useEffect(() => {
    rememberDurations({ workMinutes, breakMinutes });
  }, [workMinutes, breakMinutes]);

  let phase: TimerPhase | undefined;
  if (now !== undefined) {
    phase = timerPhaseAt(schedule, now);
  }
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
    <section aria-label={TIMER_COPY.displayLabel} className="timer-stage">
      {phase === undefined && <div aria-hidden="true" className="timer-face" />}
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
      <h2 className="section-heading">{TIMER_COPY.invalidHeading}</h2>
      <Notice>{TIMER_COPY.invalid}</Notice>
      <Button asChild={true}>
        <Link href={TIMER_PATH}>{TIMER_COPY.invalidAction}</Link>
      </Button>
    </div>
  );
}

export { InvalidTimer, TimerDisplay, TimerFace };
