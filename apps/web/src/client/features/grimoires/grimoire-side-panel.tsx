"use client";

import {
  type JSX,
  type ReactNode,
  use,
  useCallback,
  useRef,
  useState,
} from "react";
import {
  HeaderPanelContext,
  usePanelLayout,
} from "@/client/shared/header-panel-context.ts";
import { SidePanel } from "@/client/shared/side-panel.tsx";
import { useSettling } from "@/client/shared/use-hydrated.ts";
import { usePanelLocation } from "@/client/shared/use-panel-location.ts";
import { useWideScreen } from "@/client/shared/use-wide-screen.ts";

function GrimoireSidePanel({
  children,
  panel,
  labels,
}: {
  readonly children?: ReactNode;
  readonly panel: ReactNode;
  readonly labels: {
    readonly label: string;
    readonly expand: string;
    readonly collapse: string;
  };
}): JSX.Element {
  const triggerHost = use(HeaderPanelContext)?.host ?? null;
  const settling = useSettling();
  const wide = useWideScreen();
  // A drawer's manual choice belongs to the location where it was made.
  // A docked panel keeps its choice across navigation.
  const location = usePanelLocation();
  const [choice, setChoice] = useState<
    | {
        readonly location: string;
        readonly expanded: boolean;
      }
    | undefined
  >(undefined);
  let open = false;
  if (choice !== undefined && (wide || choice.location === location)) {
    open = choice.expanded;
  }
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [slides, setSlides] = useState(false);
  usePanelLayout("quest", open, slides);
  const changeOpen = useCallback(
    (next: boolean): void => {
      setChoice({ location, expanded: next });
      setSlides(dialogRef.current?.hasAttribute("data-slides") === true);
    },
    [location],
  );
  return (
    <div
      className="quest-layout flex min-w-0 flex-1 flex-col motion-safe:data-[slides=true]:transition-panel-gutter lg:data-[sidebar-open=true]:pe-(--quest-dock-inset)"
      data-settling={settling}
      data-sidebar-open={open}
      data-slides={slides}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-8">{children}</div>
      <SidePanel
        className="side-panel-quest side-panel-sidebar text-sm lg:z-(--z-dock)"
        dialogRef={dialogRef}
        trigger={{
          className: "side-panel-sidebar pointer-events-auto end-0",
          host: triggerHost,
        }}
        side="right"
        labels={{
          panel: labels.label,
          expand: labels.expand,
          collapse: labels.collapse,
        }}
        open={open}
        wide={wide}
        onOpenChange={changeOpen}
      >
        {panel}
      </SidePanel>
    </div>
  );
}

export { GrimoireSidePanel };
