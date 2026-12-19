"use client";

import { useSearchParams } from "next/navigation";
import React, {
  type JSX,
  type ReactNode,
  useCallback,
  useRef,
  useState,
} from "react";
import { PanelTimer } from "@/client/features/timer/panel-timer.tsx";
import { usePanelLayout } from "@/client/shared/header-panel-context.ts";
import { SidePanel } from "@/client/shared/side-panel.tsx";
import { useWideScreen } from "@/client/shared/use-wide-screen.ts";
import {
  TIMER_PREFERENCES_OPEN,
  TIMER_PREFERENCES_PARAM,
} from "@/shared/domain/timer/schedule.ts";
import { TIMER_COPY } from "@/shared/presentation/copy/timer.ts";

type TimerSidePanelProps =
  | { readonly kind: "timer"; readonly children?: ReactNode }
  | { readonly kind: "site-timer" };

function opensPreferences(search: URLSearchParams | null): boolean {
  return search?.get(TIMER_PREFERENCES_PARAM) === TIMER_PREFERENCES_OPEN;
}

function TimerPanel({
  panel,
  openOnArrival = false,
}: {
  readonly panel: TimerSidePanelProps;
  readonly openOnArrival?: boolean;
}): JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wide = useWideScreen();
  const [opened, setOpened] = useState<boolean>(false);
  const [slides, setSlides] = useState(false);
  const open = opened || openOnArrival === true;
  usePanelLayout(panel.kind, open, slides);
  const changeOpen = useCallback(
    (next: boolean): void => {
      setOpened(next);
      setSlides(dialogRef.current?.hasAttribute("data-slides") === true);
      if (!next && openOnArrival === true) {
        const address = new URL(globalThis.location.href);
        if (opensPreferences(address.searchParams)) {
          address.searchParams.delete(TIMER_PREFERENCES_PARAM);
          globalThis.history.replaceState(null, "", address);
        }
      }
    },
    [openOnArrival],
  );
  let openLabel: string = TIMER_COPY.openPanel;
  let closeLabel: string = TIMER_COPY.closePanel;
  let label: string | undefined = TIMER_COPY.panelLabel;
  let contents: ReactNode = <PanelTimer />;
  if (panel.kind === "timer") {
    openLabel = TIMER_COPY.preferences;
    closeLabel = TIMER_COPY.closePreferences;
    label = undefined;
    contents = panel.children;
  }

  return (
    <SidePanel
      className="timer-panel side-panel-sidebar"
      dialogRef={dialogRef}
      trigger={{ className: "end-0 bg-sidebar-surface" }}
      side="right"
      labels={{ panel: label, expand: openLabel, collapse: closeLabel }}
      open={open}
      wide={wide}
      onOpenChange={changeOpen}
    >
      {contents}
    </SidePanel>
  );
}

function TimerPreferencesPanel({
  panel,
}: {
  readonly panel: Extract<TimerSidePanelProps, { readonly kind: "timer" }>;
}): JSX.Element {
  return (
    <TimerPanel
      panel={panel}
      openOnArrival={opensPreferences(useSearchParams())}
    />
  );
}

function TimerSidePanel(panel: TimerSidePanelProps): JSX.Element {
  if (panel.kind === "site-timer") {
    return <TimerPanel panel={panel} />;
  }
  return (
    <React.Suspense>
      <TimerPreferencesPanel panel={panel} />
    </React.Suspense>
  );
}

export { TimerSidePanel };
