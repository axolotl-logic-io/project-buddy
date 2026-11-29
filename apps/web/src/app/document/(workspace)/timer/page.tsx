import type { Metadata } from "next";
import type { JSX } from "react";
import TimerSetupPage from "@/app/(stream)/(site)/(workspace)/timer/page.tsx";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

export const metadata: Metadata = { title: TIMER_COPY.title };
export const instant = true;

export default function CompleteTimerSetupPage(): JSX.Element {
  return <TimerSetupPage />;
}
