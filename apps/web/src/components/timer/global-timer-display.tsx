"use client";

import type { JSX } from "react";
import {
  parseFollowedTimers,
  useFollowedTimers,
} from "@/components/timer/followed-timers.ts";
import { TimerDisplay } from "@/components/timer/timer-display.tsx";
import type { UserId } from "@/ids.ts";
import type { TimerSchedule } from "@/timer/schedule.ts";
import { activeTimer, sameSchedule } from "@/timer/sprints.ts";

function GlobalTimerDisplay({
  account,
  schedule,
}: {
  readonly account: UserId;
  readonly schedule: TimerSchedule;
}): JSX.Element {
  const following = useFollowedTimers(account);
  const active = activeTimer(parseFollowedTimers(following));
  if (active === undefined || !sameSchedule(active, schedule)) {
    return <TimerDisplay schedule={schedule} />;
  }
  return (
    <TimerDisplay schedule={schedule} sprintScope={{ account, following }} />
  );
}

export { GlobalTimerDisplay };
