"use client";

import {
  type JSX,
  type ReactNode,
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { SidePanel } from "@/components/side-panel.tsx";
import { useWideScreen } from "@/components/use-wide-screen.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

const DOCK_KEY = "timer-panel";
const DOCKED = "docked";
const dockListeners = new Set<() => void>();

function subscribeDock(notify: () => void): () => void {
  dockListeners.add(notify);
  globalThis.addEventListener("storage", notify);
  return (): void => {
    dockListeners.delete(notify);
    globalThis.removeEventListener("storage", notify);
  };
}

function readDock(): boolean {
  return localStorage.getItem(DOCK_KEY) === DOCKED;
}

function serverDock(): boolean {
  return false;
}

function rememberDock(open: boolean): void {
  if (open) {
    localStorage.setItem(DOCK_KEY, DOCKED);
  } else {
    localStorage.removeItem(DOCK_KEY);
  }
  for (const notify of dockListeners) {
    notify();
  }
}

function TimerPreferences({
  children,
}: {
  readonly children?: ReactNode;
}): JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wide = useWideScreen();
  const docked = useSyncExternalStore(subscribeDock, readDock, serverDock);
  const [drawerOpen, setDrawerOpen] = useState(false);
  let open = drawerOpen;
  if (wide) {
    open = docked;
  }

  const changeOpen = useCallback(
    (next: boolean): void => {
      if (wide) {
        rememberDock(next);
      } else {
        setDrawerOpen(next);
      }
    },
    [wide],
  );

  return (
    <SidePanel
      className="timer-panel"
      dialogRef={dialogRef}
      triggerClassName="timer-panel-toggle"
      side="right"
      title={TIMER_COPY.preferences}
      closeLabel={TIMER_COPY.closePreferences}
      open={open}
      wide={wide}
      onOpenChange={changeOpen}
    >
      {children}
    </SidePanel>
  );
}

export { TimerPreferences };
