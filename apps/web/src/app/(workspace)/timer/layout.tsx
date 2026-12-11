import type { JSX, ReactNode } from "react";
import { PageFrame } from "@/components/ui/page-frame.tsx";

export default function TimerLayout({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <PageFrame
      layout="flush"
      className="page-frame-timer motion-safe:timer-panel-slides:transition-panel-gutter lg:timer-panel-open:pe-(--site-panel-width)"
    >
      {children}
    </PageFrame>
  );
}
