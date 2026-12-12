"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { JSX } from "react";
import { systemNowMs } from "@/clock.ts";
import { useFollowedTimers } from "@/components/timer/followed-timers.ts";
import {
  currentSprintWords,
  useSprintWords,
} from "@/components/timer/use-sprint-words.ts";
import { useTimerNow } from "@/components/timer/use-timer-now.ts";
import type { UserId } from "@/ids.ts";
import {
  formatRemaining,
  type TimerSchedule,
  timerPath,
} from "@/timer/schedule.ts";
import type { FollowedTimer } from "@/timer/sprints.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

function RunningHeaderTimer({
  account,
  history,
  schedule,
  clock,
}: {
  readonly account: UserId;
  readonly history: readonly FollowedTimer[];
  readonly schedule: TimerSchedule;
  readonly clock: () => number;
}): JSX.Element | null {
  const path = usePathname();
  const timer = useTimerNow(schedule, clock);
  const phase = timer?.phase;
  const words = useSprintWords(account, history);
  const href = timerPath(schedule);
  if (phase === undefined || phase.kind === "not-started") {
    return null;
  }
  const total = currentSprintWords(words, schedule, timer?.now);
  return (
    <div
      data-header-timer=""
      className="header-timer ms-1 me-(--trail-end) max-w-header-timer flex-none max-trail-compact:min-w-24 max-trail-compact:max-w-header-timer-phone"
    >
      <Link
        href={href}
        className="flex min-h-(--target-size) flex-wrap place-content-center items-center gap-x-1 rounded-control px-2 text-center text-foreground text-xs tabular-nums hover:bg-field max-trail-compact:grid max-trail-compact:place-items-center"
      >
        <span className="sr-only">{TIMER_COPY.headerLabel} </span>
        <span className="max-w-full truncate">
          {TIMER_COPY.phase(phase.kind)}
          {TIMER_COPY.headerSeparator}
          {formatRemaining(phase.remainingMs)}
        </span>
        {total !== undefined && (
          <span className="max-w-full truncate">
            <span aria-hidden="true" className="max-trail-compact:hidden">
              {TIMER_COPY.headerSeparator}
            </span>
            {TIMER_COPY.sprintWords(total)}
          </span>
        )}
      </Link>
      {path !== href && (
        <p className="sr-only" role="status">
          {TIMER_COPY.phaseStarted(phase.kind)}
        </p>
      )}
    </div>
  );
}

function HeaderTimer({
  account,
  clock = systemNowMs,
}: {
  readonly account: UserId;
  readonly clock?: () => number;
}): JSX.Element | null {
  const { schedule, history } = useFollowedTimers(account);
  if (schedule === undefined) {
    return null;
  }
  return (
    <RunningHeaderTimer
      account={account}
      history={history}
      schedule={schedule}
      clock={clock}
    />
  );
}

export { HeaderTimer };
