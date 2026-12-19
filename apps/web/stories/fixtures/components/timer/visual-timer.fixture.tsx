import type { JSX } from "react";
import InvalidTimerPage from "@/app/timer/[...invalid]/page.tsx";
import { PageHeader } from "@/client/features/site/page-header.tsx";
import { CurrentTimerProvider } from "@/client/features/timer/current-timer-provider.tsx";
import { TimerDisplay } from "@/client/features/timer/timer-display.tsx";
import { TimerSetup } from "@/client/features/timer/timer-setup.tsx";
import type { UserId } from "@/shared/domain/ids.ts";
import type { TimerSchedule } from "@/shared/domain/timer/schedule.ts";
import { TimerLayout } from "@/shared/presentation/timer/timer-layout.tsx";
import { TIMER_START } from "../../../features/timer/timer-runtime.fixture.tsx";
import { inPageFrame } from "../../app/page-frame.fixture.tsx";

const WORK = 50;

const BREAK = 10;

const FIFTY_TEN: TimerSchedule = {
  workMinutes: WORK,
  breakMinutes: BREAK,
  startMs: TIMER_START,
};
function currentTimerProviderFixture({
  account,
  startTime,
}: {
  readonly account: UserId;
  readonly startTime: () => number;
}): JSX.Element {
  return (
    <CurrentTimerProvider
      account={account}
      initial={{
        revision: 1,
        history: [{ schedule: FIFTY_TEN, fromMs: TIMER_START }],
      }}
    >
      <div className="flex min-h-dvh flex-col">
        <PageHeader showTimerPanel={false} />
        {inPageFrame(
          <TimerLayout running={true}>
            <TimerDisplay clock={startTime} schedule={FIFTY_TEN} />
          </TimerLayout>,
          true,
        )}
      </div>
    </CurrentTimerProvider>
  );
}

function invalidTimerPageFixture(): JSX.Element {
  return <InvalidTimerPage />;
}

function visualTimerFixture({
  halfMinuteIntoWork,
}: {
  readonly halfMinuteIntoWork: () => number;
}): JSX.Element {
  return (
    <div className="flex min-h-dvh flex-col">
      <PageHeader />
      {inPageFrame(
        <TimerLayout running={true}>
          <TimerDisplay clock={halfMinuteIntoWork} schedule={FIFTY_TEN} />
        </TimerLayout>,
        true,
      )}
    </div>
  );
}

function visualTimer2Fixture({
  startTime,
}: {
  readonly startTime: () => number;
}): JSX.Element {
  return (
    <>
      <TimerSetup clock={startTime} />
      <TimerDisplay schedule={FIFTY_TEN} />
    </>
  );
}

export {
  BREAK,
  currentTimerProviderFixture,
  FIFTY_TEN,
  invalidTimerPageFixture,
  visualTimer2Fixture,
  visualTimerFixture,
  WORK,
};
