import type { Metadata } from "next";
import type { ComponentProps, JSX } from "react";
import TimerPage from "@/app/(stream)/(site)/(workspace)/timer/[work]/[break]/[start]/page.tsx";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

export const metadata: Metadata = { title: TIMER_COPY.runningTitle };

export default function CompleteTimerPage(
  props: ComponentProps<typeof TimerPage>,
): JSX.Element {
  return <TimerPage {...props} />;
}
