import type { Metadata } from "next";
import type { JSX } from "react";
import { currentUser } from "@/auth/current-user.ts";
import { GlobalTimerDisplay } from "@/components/timer/global-timer-display.tsx";
import {
  InvalidTimer,
  TimerDisplay,
} from "@/components/timer/timer-display.tsx";
import { TimerPageBody } from "@/components/timer/timer-page-body.tsx";
import { parseTimerTheme, TIMER_THEME_PARAM } from "@/themes/theme-choice.ts";
import { TimerLinkTheme } from "@/themes/timer-link-theme.tsx";
import {
  GLOBAL_START_MS,
  parseTimerSchedule,
  TIMER_MODE_PARAM,
  TIMER_ONLY_VALUE,
} from "@/timer/schedule.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

export const metadata: Metadata = { title: TIMER_COPY.runningTitle };

// A timer link: the schedule its path names, running, or why it names
// none. The link holds only the schedule, so opening it reaches no quest,
// and anyone may open it, signed in or not.
export default async function TimerPage({
  params,
  searchParams,
}: PageProps<"/timer/[work]/[break]/[start]">): Promise<JSX.Element> {
  const schedule = parseTimerSchedule(await params);
  const query = await searchParams;
  const theme = parseTimerTheme(query[TIMER_THEME_PARAM]);
  // ?mode=focus shows only the timer: no header, trail or panels.
  const timerOnly = query[TIMER_MODE_PARAM] === TIMER_ONLY_VALUE;
  let display = <InvalidTimer />;
  if (schedule !== undefined) {
    display = <TimerDisplay schedule={schedule} />;
    if (schedule.startMs === GLOBAL_START_MS) {
      const user = await currentUser();
      if (user !== undefined) {
        display = <GlobalTimerDisplay account={user.id} schedule={schedule} />;
      }
    }
  }
  return (
    <TimerPageBody running={schedule !== undefined} focus={timerOnly}>
      {theme !== undefined && <TimerLinkTheme mode={theme} />}
      {display}
    </TimerPageBody>
  );
}
