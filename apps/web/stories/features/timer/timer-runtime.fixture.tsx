import type { JSX, ReactNode } from "react";
import { PageHeader } from "@/client/features/site/page-header.tsx";
import { TimerContext } from "@/client/features/timer/account-timer-context.ts";
import { TimerDisplay } from "@/client/features/timer/timer-display.tsx";
import { TimerSetup } from "@/client/features/timer/timer-setup.tsx";
import { TimerTrailTools } from "@/client/features/timer/timer-trail-tools.tsx";
import { TrailBand } from "@/server/views/site/trail-band.tsx";
import type { UserId } from "@/shared/domain/ids.ts";
import type { TimerSchedule } from "@/shared/domain/timer/schedule.ts";
import { TIMER_COPY } from "@/shared/presentation/copy/timer.ts";

// 15 November 2026, 09:00 UTC: when the tests' timers start.
const TIMER_START = Date.parse("2026-11-15T09:00:00Z");

function timerSetupFixture(
  account: UserId,
  read: () => number,
  start: (schedule: TimerSchedule) => Promise<TimerSchedule>,
): JSX.Element {
  return (
    <TimerContext
      value={{
        account,
        schedule: undefined,
        history: [],
        start,
      }}
    >
      <TimerSetup clock={read} />
    </TimerContext>
  );
}

function runningTimerFixture(
  schedule: TimerSchedule,
  read: () => number,
  account?: UserId,
): ReactNode {
  let view: ReactNode = (
    <>
      <PageHeader
        showTimerPanel={false}
        trail={
          <TrailBand
            items={[
              {
                label: TIMER_COPY.scheduleName(
                  schedule.workMinutes,
                  schedule.breakMinutes,
                ),
                action: <TimerTrailTools schedule={schedule} />,
              },
            ]}
          />
        }
      />
      <TimerDisplay clock={read} schedule={schedule} />
    </>
  );
  if (account !== undefined) {
    view = (
      <TimerContext
        value={{
          account,
          schedule,
          history: [],
          start: (next: TimerSchedule): Promise<TimerSchedule> =>
            Promise.resolve(next),
        }}
      >
        {view}
      </TimerContext>
    );
  }
  return view;
}

export { runningTimerFixture, TIMER_START, timerSetupFixture };
