"use client";

import {
  type JSX,
  type ReactNode,
  use,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { HeaderPanelContext } from "@/components/header-panel-context.ts";
import { QuestPanelNavigationContext } from "@/components/quest-panel-navigation-context.ts";
import { SidePanel } from "@/components/side-panel.tsx";
import { useSettling } from "@/components/use-hydrated.ts";
import { usePanelLocation } from "@/components/use-panel-location.ts";
import { useWideScreen } from "@/components/use-wide-screen.ts";

function QuestSidePanel({
  children,
  panel,
  initiallyOpen = false,
  labels,
}: {
  readonly children?: ReactNode;
  readonly panel: ReactNode;
  readonly initiallyOpen?: boolean;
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
  let expanded: boolean | undefined;
  let open: boolean = wide || initiallyOpen === true;
  if (choice !== undefined && (wide || choice.location === location)) {
    ({ expanded } = choice);
    open = expanded;
  }
  const dialogRef = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (open === true && initiallyOpen === true) {
      dialogRef.current
        ?.querySelector("[data-side-panel-body]")
        ?.scrollTo({ top: 0 });
    }
  }, [initiallyOpen, open]);
  const changeOpen = useCallback(
    (next: boolean): void => {
      setChoice({ location, expanded: next });
    },
    [location],
  );
  const follow = useCallback((): void => {
    if (!wide) {
      changeOpen(false);
    }
  }, [changeOpen, wide]);
  return (
    <div
      className="quest-layout flex min-w-0 flex-1 flex-col motion-safe:has-[>.quest-sidebar-frame[data-slides]]:transition-panel-gutter lg:data-[sidebar-open=auto]:pe-(--quest-panel-width) lg:data-[sidebar-open=true]:pe-(--quest-panel-width)"
      data-settling={settling}
      data-sidebar-open={expanded ?? "auto"}
    >
      <div className="mx-auto flex w-full min-w-0 max-w-(--page-column-width) flex-1 flex-col gap-8">
        {children}
      </div>
      <SidePanel
        kind="quest"
        className="quest-sidebar-frame side-panel-quest side-panel-sidebar text-sm lg:z-20"
        dialogRef={dialogRef}
        triggerClassName="quest-sidebar-expand side-panel-sidebar quest-panel-open:invisible end-0"
        triggerHost={triggerHost}
        side="right"
        label={labels.label}
        openLabel={labels.expand}
        closeLabel={labels.collapse}
        open={open}
        wide={wide}
        onOpenChange={changeOpen}
      >
        <QuestPanelNavigationContext value={follow}>
          {panel}
        </QuestPanelNavigationContext>
      </SidePanel>
    </div>
  );
}

export { QuestSidePanel };
