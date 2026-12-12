"use client";

import type { JSX } from "react";
import { useFollowedTimers } from "@/components/timer/followed-timers.ts";
import { TimerDisplay } from "@/components/timer/timer-display.tsx";
import type { UserId } from "@/ids.ts";
import type { TimerSchedule } from "@/timer/schedule.ts";
import { sameSchedule } from "@/timer/sprints.ts";

function GlobalTimerDisplay({
  account,
  schedule,
}: {
  readonly account: UserId;
  readonly schedule: TimerSchedule;
}): JSX.Element {
  const { schedule: active, history } = useFollowedTimers(account);
  if (active === undefined || !sameSchedule(active, schedule)) {
    return <TimerDisplay schedule={schedule} />;
  }
  return (
    <TimerDisplay schedule={schedule} sprintScope={{ account, history }} />
  );
}

export { GlobalTimerDisplay };
