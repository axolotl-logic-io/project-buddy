"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { JSX } from "react";
import { systemNowMs } from "@/clock.ts";
import {
  parseFollowedTimers,
  useFollowedTimers,
} from "@/components/timer/followed-timers.ts";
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
  timerPhaseAt,
} from "@/timer/schedule.ts";
import { activeTimer } from "@/timer/sprints.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

function RunningHeaderTimer({
  account,
  following,
  schedule,
  clock,
}: {
  readonly account: UserId;
  readonly following: string;
  readonly schedule: TimerSchedule;
  readonly clock: () => number;
}): JSX.Element | null {
  const path = usePathname();
  const now = useTimerNow(schedule, clock);
  const words = useSprintWords(account, following);
  const href = timerPath(schedule);
  if (now === undefined) {
    return null;
  }
  const phase = timerPhaseAt(schedule, now);
  if (phase.kind === "not-started") {
    return null;
  }
  const total = currentSprintWords(words, schedule, now);
  return (
    <div className="header-timer">
      <Link href={href} className="header-timer-link">
        <span className="sr-only">{TIMER_COPY.headerLabel} </span>
        <span>
          {TIMER_COPY.phase(phase.kind)}
          {TIMER_COPY.headerSeparator}
          {formatRemaining(phase.remainingMs)}
        </span>
        {total !== undefined && (
          <span>
            <span aria-hidden="true" className="header-timer-separator">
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
  const following = useFollowedTimers(account);
  const schedule = activeTimer(parseFollowedTimers(following));
  if (schedule === undefined) {
    return null;
  }
  return (
    <RunningHeaderTimer
      account={account}
      following={following}
      schedule={schedule}
      clock={clock}
    />
  );
}

export { HeaderTimer };
