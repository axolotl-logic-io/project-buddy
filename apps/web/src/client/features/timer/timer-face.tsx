"use client";

import { type JSX, useId, useSyncExternalStore } from "react";
import {
  formatRemaining,
  type TimerPhase,
} from "@/shared/domain/timer/schedule.ts";
import { TIMER_COPY } from "@/shared/presentation/copy/timer.ts";
import {
  readAppliedTheme,
  subscribeToThemeChoice,
} from "@/shared/presentation/themes/theme-choice.ts";
import {
  DEFAULT_THEME,
  findTheme,
  THEME_TIMER_FACES,
  type Theme,
} from "@/shared/presentation/themes/themes.ts";
import { TIMER_FACE_CLASSES } from "@/shared/presentation/timer/timer-classes.ts";
import { TimerDial } from "@/shared/presentation/timer/timer-dial.tsx";
import { TimerHourglass } from "@/shared/presentation/timer/timer-hourglass.tsx";
import { ProgressArc } from "@/shared/presentation/ui/progress-arc.tsx";

// The ring's centre in the face's view. Each theme sets the ring's radius
// and stroke in CSS; this radius is the contract's default.
const RING_CENTRE = 210;
const RING_RADIUS = 164;
const MS_PER_HOUR = 3_600_000;

function serverTheme(): Theme {
  return DEFAULT_THEME;
}

// The nearest known appearance chooses one illustration. The name and
// countdown are shared by both faces.
function TimerFace({
  phase,
  theme,
  upcoming,
  words,
  reserveSprintSpace = false,
}: {
  readonly theme?: Theme;
  readonly words: number | undefined;
  readonly upcoming?: number | undefined;
  readonly phase: Extract<TimerPhase, { kind: "work" | "break" }>;
  readonly reserveSprintSpace?: boolean;
}): JSX.Element {
  const applied = useSyncExternalStore(
    subscribeToThemeChoice,
    readAppliedTheme,
    serverTheme,
  );
  const drawing =
    THEME_TIMER_FACES[theme ?? findTheme(applied) ?? DEFAULT_THEME];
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
    <div
      className={TIMER_FACE_CLASSES}
      data-timer-layout-face=""
      data-sprint={reserveSprintSpace === true || sprint !== undefined}
    >
      {drawing === "hourglass" && (
        <TimerHourglass elapsedFraction={phase.elapsedFraction} />
      )}
      {drawing === "dial" && <DialFace phase={phase} />}
      <div
        className="flex timer-in-panel:max-w-full flex-col timer-viewport:timer-dial:items-center timer-viewport:timer-viewport-compact:items-center timer-viewport:items-stretch justify-self-stretch"
        data-timer-readout=""
      >
        <div className="relative">
          <h2 className="text-(length:--timer-phase-size) timer-dial:absolute inset-x-0 bottom-full font-normal font-timer-phase timer-viewport:text-timer-page-phase leading-timer-phase">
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
        {(reserveSprintSpace === true || sprint !== undefined) && (
          <p
            aria-hidden={sprint === undefined}
            className="timer-sprint-words timer-dial:absolute inset-x-0 top-(--timer-next-offset) mt-1 min-h-lh font-semibold text-sm tabular-nums"
          >
            {sprint}
          </p>
        )}
        <p
          data-timer-next=""
          className="timer-in-panel:static timer-dial:absolute relative timer-in-panel:inset-x-0 top-(--timer-next-offset) mt-(--timer-next-margin) timer-in-panel:mt-2 pt-(--timer-next-padding) timer-dial:font-heading text-foreground text-sm tracking-timer-next before:absolute timer-viewport:timer-viewport-compact:before:start-timer-next-rule before:top-0 timer-dial:before:hidden timer-in-panel:before:hidden before:w-12 before:border-line before:border-t max-timer-hourglass:before:start-timer-next-rule [.timer-sprint-words+&]:top-timer-next-after-words"
        >
          {next}
        </p>
      </div>
    </div>
  );
}

function DialFace({
  phase,
}: {
  readonly phase: Extract<TimerPhase, { kind: "work" | "break" }>;
}): JSX.Element {
  const giltId = useId();
  let arc = "";
  if (phase.kind === "break") {
    arc = "stroke-accent";
  }
  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 timer-in-panel:col-start-1 timer-in-panel:row-start-1 size-full"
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
  );
}

export { TimerFace };
