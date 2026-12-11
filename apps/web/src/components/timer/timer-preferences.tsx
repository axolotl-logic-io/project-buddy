"use client";

import { type JSX, type ReactNode, useRef, useState } from "react";
import { SidePanel } from "@/components/side-panel.tsx";
import { useWideScreen } from "@/components/use-wide-screen.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

// Timer preferences start closed on every Timer page, docked on a wide
// screen or a drawer on a narrow one, so starting or running a timer shows
// the timer alone.
function TimerPreferences({
  children,
}: {
  readonly children?: ReactNode;
}): JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wide = useWideScreen();
  const [open, setOpen] = useState(false);

  return (
    <SidePanel
      kind="timer"
      className="timer-panel side-panel-sidebar"
      dialogRef={dialogRef}
      triggerClassName="timer-panel-toggle end-0 bg-sidebar-surface"
      side="right"
      openLabel={TIMER_COPY.preferences}
      closeLabel={TIMER_COPY.closePreferences}
      open={open}
      wide={wide}
      onOpenChange={setOpen}
    >
      {children}
    </SidePanel>
  );
}

export { TimerPreferences };
