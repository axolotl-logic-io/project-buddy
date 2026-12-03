"use client";

import {
  type JSX,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { HYDRATED_ATTRIBUTE } from "@/components/header-panel-control-attribute.ts";
import { slideFromNow } from "@/components/panel-slide.ts";
import { OpenQuestPanelContext } from "@/components/quest-panel-context.ts";
import { QuestPanelNavigationContext } from "@/components/quest-panel-navigation-context.ts";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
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
  const panelId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }
    if (dialog.open) {
      dialog.close();
    }
    if (open === true) {
      if (wide) {
        // Nonmodal desktop navigation must not take focus from the composer.
        dialog.setAttribute("open", "");
      } else {
        dialog.showModal();
      }
      if (initiallyOpen === true) {
        dialog.scrollTop = 0;
      }
    }
    // Next can keep the previous page mounted while hiding it. Close its
    // modal before it leaves the screen so it releases the new page.
    return (): void => {
      dialog.close();
    };
  }, [open, wide, initiallyOpen]);
  const openerRef = useRef<HTMLElement>(null);
  const expand = useCallback((): void => {
    slideFromNow(dialogRef.current);
    setChoice({ location, expanded: true });
  }, [location]);
  const openFromPage = useCallback(
    (opener: HTMLElement): void => {
      openerRef.current = opener;
      expand();
    },
    [expand],
  );
  const collapse = useCallback((): void => {
    slideFromNow(dialogRef.current);
    setChoice({ location, expanded: false });
    const opener = openerRef.current;
    openerRef.current = null;
    queueMicrotask(() => {
      if (opener?.checkVisibility()) {
        opener.focus();
      } else {
        toggleRef.current?.focus();
      }
    });
  }, [location]);
  const follow = useCallback((): void => {
    if (wide === false) {
      setChoice({ location, expanded: false });
    }
  }, [location, wide]);
  const cancel = useCallback(
    (event: SyntheticEvent<HTMLDialogElement>): void => {
      event.preventDefault();
      collapse();
    },
    [collapse],
  );
  const expandButton = (
    <Button
      ref={toggleRef}
      variant="quiet"
      className="panel-toggle panel-edge-tab quest-sidebar-expand"
      aria-label={labels.expand}
      title={labels.expand}
      aria-expanded={open}
      aria-controls={panelId}
      hidden={open}
      onClick={expand}
    >
      <Icon name="sidebar" />
    </Button>
  );
  let expandControl = expandButton;
  if (isHydrated && headerSlot !== null) {
    expandControl = createPortal(expandButton, headerSlot);
  }
  return (
    <div
      className="quest-layout"
      data-settling={settling}
      data-sidebar-open={expanded ?? "auto"}
      ref={layoutRef}
    >
      <div className="quest-main">
        <OpenQuestPanelContext value={openFromPage}>
          {children}
        </OpenQuestPanelContext>
      </div>
      {expandControl}
      <dialog
        id={panelId}
        ref={dialogRef}
        onCancel={cancel}
        className="quest-sidebar-frame"
        aria-label={labels.label}
      >
        <aside className="quest-sidebar" aria-label={labels.label}>
          <div className="quest-panel-heading">
            <Button
              variant="quiet"
              className="panel-toggle panel-edge-tab quest-sidebar-collapse"
              aria-label={labels.collapse}
              title={labels.collapse}
              aria-expanded={open}
              aria-controls={panelId}
              onClick={collapse}
            >
              <Icon name="sidebar" />
            </Button>
            <h2 className="flex min-w-0 items-center gap-2 font-heading text-lg">
              {icon !== undefined && (
                <Icon name={icon} className="text-primary" />
              )}
              <span className="truncate">{title}</span>
            </h2>
          </div>
          <QuestPanelNavigationContext value={follow}>
            {panel}
          </QuestPanelNavigationContext>
        </aside>
      </dialog>
    </div>
  );
}

export { QuestSidePanel };
