import type { JSX } from "react";
import { TimerLinkTheme } from "@/client/features/appearance/timer-link-theme.tsx";
import { StreamUrlGenerator } from "@/client/features/timer/stream-url-generator.tsx";
import { USER_ID } from "@/shared/domain/ids.ts";
import { TIMER_START } from "../../../features/timer/timer-runtime.fixture.tsx";

const ACCOUNT = USER_ID.parse("00000000-0000-4000-8000-000000000001");

const SCHEDULE = {
  workMinutes: 50,
  breakMinutes: 10,
  startMs: TIMER_START,
} as const;
function streamUrlGeneratorFixture(): JSX.Element {
  return <StreamUrlGenerator account={ACCOUNT} schedule={SCHEDULE} />;
}

function timerLinkThemeFixture(): JSX.Element {
  return <TimerLinkTheme theme="soot-brass" />;
}

export { ACCOUNT, SCHEDULE, streamUrlGeneratorFixture, timerLinkThemeFixture };
