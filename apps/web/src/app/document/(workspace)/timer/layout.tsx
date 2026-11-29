import type { ComponentProps, JSX } from "react";
import TimerLayout from "@/app/(stream)/(site)/(workspace)/timer/layout.tsx";

export default function CompleteTimerLayout(
  props: ComponentProps<typeof TimerLayout>,
): JSX.Element {
  return <TimerLayout {...props} />;
}
