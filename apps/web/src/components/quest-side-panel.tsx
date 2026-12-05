"use client";

import {
  type JSX,
  type ReactNode,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { HYDRATED_ATTRIBUTE } from "@/components/header-panel-control-attribute.ts";
import { QuestPanelNavigationContext } from "@/components/quest-panel-navigation-context.ts";
import { SidePanel } from "@/components/side-panel.tsx";
import type { Icon } from "@/components/ui/icon.tsx";
import { useHydrated, useSettling } from "@/components/use-hydrated.ts";
import { usePanelLocation } from "@/components/use-panel-location.ts";
import { useWideScreen } from "@/components/use-wide-screen.ts";

// The App Router keeps a page the user left mounted but hidden, with its
// header slot, so the document can hold several page headers. The quest
// panel's control belongs in the one on screen, once React has hydrated it
// (header-panel-control.tsx).
function headerControlOnScreen(): HTMLElement | null {
  for (const header of document.querySelectorAll(".page-header")) {
    if (header.checkVisibility()) {
      return header.querySelector<HTMLElement>(
        `.header-panel-control[${HYDRATED_ATTRIBUTE}]`,
      );
    }
  }
  return null;
}

// Keeps slot in the header on screen while the page is shown, or in
// fallback when no header is, or until it is hydrated. Hiding or leaving
// the page takes it out at once, so the next page's header never holds a
// quest panel control.
function useHeaderSlot(
  slot: HTMLElement | null,
  fallback: RefObject<HTMLElement | null>,
): void {
  useLayoutEffect(() => {
    if (slot === null) {
      return;
    }
    const own = slot;
    function follow(): void {
      const home = headerControlOnScreen() ?? fallback.current;
      if (home === null) {
        own.remove();
      } else if (own.parentElement !== home) {
        home.append(own);
      }
    }
    // Page changes add headers or hide and show kept ones, and a header
    // is marked once it is hydrated.
    const observer = new MutationObserver(follow);
    observer.observe(document.body, {
      attributeFilter: ["style", HYDRATED_ATTRIBUTE],
      childList: true,
      subtree: true,
    });
    follow();
    return (): void => {
      observer.disconnect();
      own.remove();
    };
  }, [slot, fallback]);
}

function newHeaderSlot(): HTMLElement | null {
  if (typeof document === "undefined") {
    return null;
  }
  const slot = document.createElement("div");
  slot.className = "header-panel-slot";
  return slot;
}

function QuestSidePanel({
  children,
  panel,
  title,
  initiallyOpen = false,
  labels,
  icon,
}: {
  readonly children?: ReactNode;
  readonly panel: ReactNode;
  readonly title: string;
  readonly icon?: Parameters<typeof Icon>[0]["name"];
  readonly initiallyOpen?: boolean;
  readonly labels: {
    readonly label: string;
    readonly expand: string;
    readonly collapse: string;
  };
}): JSX.Element {
  const [headerSlot] = useState(newHeaderSlot);
  const layoutRef = useRef<HTMLDivElement>(null);
  useHeaderSlot(headerSlot, layoutRef);
  const isHydrated = useHydrated();
  // Once hydrated, the panel opens docked on a wide screen, and its control
  // moves into the page header.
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
        ?.querySelector(".side-panel-body")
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
  let triggerHost: HTMLElement | null = null;
  if (isHydrated) {
    triggerHost = headerSlot;
  }
  return (
    <div
      className="quest-layout"
      data-settling={settling}
      data-sidebar-open={expanded ?? "auto"}
      ref={layoutRef}
    >
      <div className="quest-main">{children}</div>
      <SidePanel
        className="quest-sidebar-frame"
        dialogRef={dialogRef}
        triggerClassName="quest-sidebar-expand"
        triggerHost={triggerHost}
        side="right"
        title={title}
        headingIcon={icon}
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
