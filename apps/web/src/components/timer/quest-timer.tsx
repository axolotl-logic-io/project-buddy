"use client";

import { type JSX, useCallback } from "react";
import {
  followTimer,
  parseFollowedTimers,
  useFollowedTimers,
} from "@/components/timer/followed-timers.ts";
import { TimerDisplay } from "@/components/timer/timer-display.tsx";
import { TimerSettings } from "@/components/timer/timer-setup.tsx";
import type { QuestId, UserId } from "@/ids.ts";
import type { TimerSchedule } from "@/timer/schedule.ts";
import { activeTimer } from "@/timer/sprints.ts";

function QuestTimer({
  account,
  questId,
}: {
  readonly account: UserId;
  readonly questId: QuestId;
}): JSX.Element {
  const following = useFollowedTimers(account, questId);
  const schedule = activeTimer(parseFollowedTimers(following));
  const start = useCallback(
    (next: TimerSchedule): void => {
      followTimer(account, next, next.startMs, questId);
    },
    [account, questId],
  );
  return (
    <div
      data-quest-timer=""
      className="quest-timer timer-quest-dimensions grid min-w-0 gap-3"
    >
      {schedule !== undefined && (
        <TimerDisplay
          schedule={schedule}
          showNextDuration={true}
          sprintScope={{ account, following, questId }}
        />
      )}
      <TimerSettings onStart={start} running={schedule !== undefined} />
    </div>
  );
}

export { QuestTimer };
