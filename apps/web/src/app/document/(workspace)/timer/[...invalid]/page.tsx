import type { Metadata } from "next";
import type { JSX } from "react";
import InvalidTimerPage from "@/app/(stream)/(site)/(workspace)/timer/[...invalid]/page.tsx";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

export const metadata: Metadata = { title: TIMER_COPY.runningTitle };

export default function CompleteInvalidTimerPage(): JSX.Element {
  return <InvalidTimerPage />;
}
