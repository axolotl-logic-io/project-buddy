"use client";

import { type JSX, useCallback } from "react";
import { systemNowMs } from "@/clock.ts";
import { selectQuestPanelTab } from "@/components/quest-panel-tab.ts";
import {
  parseFollowedTimers,
  useFollowedTimers,
} from "@/components/timer/followed-timers.ts";
import { useTimerNow } from "@/components/timer/use-timer-now.ts";
import { Icon } from "@/components/ui/icon.tsx";
import type { QuestId, UserId } from "@/ids.ts";
import {
  formatRemaining,
  type TimerSchedule,
  timerPhaseAt,
} from "@/timer/schedule.ts";
import { activeTimer } from "@/timer/sprints.ts";
import { QUEST_SIDEBAR_COPY } from "@/ui/copy/quest-sidebar.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

function RunningTimeLeft({
  schedule,
  clock,
}: {
  readonly schedule: TimerSchedule;
  readonly clock: () => number;
}): JSX.Element | null {
  const now = useTimerNow(schedule, clock);
  const showTimer = useCallback((): void => {
    selectQuestPanelTab("timer");
  }, []);
  if (now === undefined) {
    return null;
  }
  const phase = timerPhaseAt(schedule, now);
  if (phase.kind === "not-started") {
    return null;
  }
  const left = formatRemaining(phase.remainingMs);
  return (
    <button
      aria-label={QUEST_SIDEBAR_COPY.timeLeft(
        TIMER_COPY.phase(phase.kind),
        left,
      )}
      className="me-(--header-gutter) inline-flex min-h-(--target-size) shrink-0 items-center gap-1.5 self-end rounded-control px-2 font-heading font-semibold text-muted tabular-nums hover:text-foreground"
      onClick={showTimer}
      type="button"
    >
      <Icon name="hourglass" />
      {left}
    </button>
  );
}

// The time left in the quest's running Timer, as a button to the Timer tab.
function QuestPanelTimeLeft({
  account,
  questId,
  clock = systemNowMs,
}: {
  readonly account: UserId;
  readonly questId: QuestId;
  readonly clock?: () => number;
}): JSX.Element | null {
  const following = useFollowedTimers(account, questId);
  const schedule = activeTimer(parseFollowedTimers(following));
  if (schedule === undefined) {
    return null;
  }
  return <RunningTimeLeft schedule={schedule} clock={clock} />;
}

export { QuestPanelTimeLeft };
