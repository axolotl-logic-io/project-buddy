"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  type JSX,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AppearanceChoices } from "@/components/appearance-choices.tsx";
import { slideFromNow, slideOnCancel } from "@/components/panel-slide.ts";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { useSettling } from "@/components/use-hydrated.ts";
import { useWideScreen } from "@/components/use-wide-screen.ts";
import { CREDITS_COPY } from "@/ui/copy/credits.ts";
import { SITE_PANEL_COPY } from "@/ui/copy/site.ts";

// The Timer panel remembers whether it is docked on a wide screen.
const DOCKED = "docked";
const dockedListeners = new Set<() => void>();

function subscribeDocked(notify: () => void): () => void {
  dockedListeners.add(notify);
  globalThis.addEventListener("storage", notify);
  return (): void => {
    dockedListeners.delete(notify);
    globalThis.removeEventListener("storage", notify);
  };
}

function isDocked(key: string): boolean {
  return localStorage.getItem(key) === DOCKED;
}

function serverDocked(): boolean {
  return false;
}

function setDocked(key: string, docked: boolean): void {
  if (docked) {
    localStorage.setItem(key, DOCKED);
  } else {
    localStorage.removeItem(key);
  }
  for (const notify of dockedListeners) {
    notify();
  }
}

// Whether a plain click follows a panel link in this tab, which closes the
// panel at once. A click that opens the link elsewhere leaves it open.
function followsHere(event: MouseEvent<HTMLAnchorElement>): boolean {
  return !(
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  );
}

// A docked site panel closing for a link to another page keeps the
// breadcrumbs' room until that page shows (roles/trail-band.css), so the page
// header doesn't move before the page does. SidePanel clears it then.
function keepRoomFor(link: HTMLAnchorElement, dialog: HTMLDialogElement): void {
  const { pathname, search } = globalThis.location;
  if (`${link.pathname}${link.search}` !== `${pathname}${search}`) {
    dialog.setAttribute("data-leaving", "");
  }
}

// Closes the panel when followed, even to the page already shown.
function closeOnFollow(event: MouseEvent<HTMLAnchorElement>): void {
  const dialog = event.currentTarget.closest("dialog");
  if (dialog === null || !followsHere(event)) {
    return;
  }
  keepRoomFor(event.currentTarget, dialog);
  dialog.close();
}

function PanelLink({
  href,
  children,
}: {
  readonly href: string;
  readonly children: string;
}): JSX.Element {
  // Prefetched with the page's address, which Quests and the Grimoire
  // read, so each opens at once from the session's App Shell.
  return (
    <Link
      className="panel-link"
      href={href}
      onClick={closeOnFollow}
      prefetch={true}
    >
      {children}
    </Link>
  );
}

// Whether a click on a modal drawer landed on its backdrop, beside it.
function onBackdrop(event: MouseEvent<HTMLDialogElement>): boolean {
  const dialog = event.currentTarget;
  if (event.target !== dialog || !dialog.matches(":modal")) {
    return false;
  }
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  return (
    event.clientX < left ||
    event.clientX > right ||
    event.clientY < top ||
    event.clientY > bottom
  );
}

// A dialog opened over the page, such as Quick Add, is in front.
const DIALOG_IN_FRONT = ["[role=dialog]", "[data-state=open]"].join("");

const PANEL_CONTROLS = "button, a[href], input, select, textarea";

// Native dialogs can send a final Tab to the document body. Keep the drawer's
// first and last controls adjacent in keyboard order instead.
function containDrawerFocus(event: KeyboardEvent<HTMLDialogElement>): void {
  if (event.key !== "Tab" || !event.currentTarget.matches(":modal")) {
    return;
  }
  const controls = [
    ...event.currentTarget.querySelectorAll<HTMLElement>(PANEL_CONTROLS),
  ].filter(
    (control) =>
      !control.matches(":disabled") &&
      control.getClientRects().length > 0 &&
      getComputedStyle(control).visibility !== "hidden",
  );
  const first = controls.at(0);
  const last = controls.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
}

// The site panel, on the left of every page, mirroring the quest panel on
// the right: a button at the breadcrumb row's left end opens it from
// that row, holding links (the @header slot's, or none for a visitor),
// the appearance choices, and, for everyone, a link to the Credits
// page. The open panel hides that button and puts its own close button
// at the same point.
// It opens over the page and never changes the page's size or flow. On a
// wide screen it docks there, leaving the page in reach; narrower, it is a
// modal drawer over the page, so the keyboard stays in it. Either way,
// Escape, its close button, following a link or a click beside it closes
// it. A click in a dialog it opened, such as Quick Add, leaves it open.
// The Timer panel, which remembers being docked, stays docked through a
// click beside it. The page beside it isn't dimmed, so a theme or mode
// chosen in it shows there at once.
// Opening it from its button moves focus to the close button, and closing
// it returns focus to its button. The links are rendered inside the closed
// panel. On the sign-in page, account links can stream in separately.
function SidePanel({
  children,
  title,
  closeLabel,
  location,
  storageKey,
  side = "left",
}: {
  readonly children: ReactNode;
  readonly title: string;
  readonly closeLabel: string;
  readonly location?: string | undefined;
  readonly storageKey?: string;
  readonly side?: "left" | "right";
}): JSX.Element {
  const wide = useWideScreen();
  // A docked panel opens once hydrated.
  const settling = useSettling();
  const readDocked = useCallback(
    (): boolean => storageKey !== undefined && isDocked(storageKey),
    [storageKey],
  );
  const docked = useSyncExternalStore(
    subscribeDocked,
    readDocked,
    serverDocked,
  );
  let panelClass = "site-panel";
  let toggleClass = "panel-toggle panel-edge-tab site-panel-toggle";
  let icon: "site-panel" | "sidebar" = "site-panel";
  if (side === "right") {
    panelClass += " timer-panel";
    toggleClass += " timer-panel-toggle";
    icon = "sidebar";
  }
  const [panelLocation, setPanelLocation] = useState(location);
  const [open, setOpen] = useState(false);
  if (panelLocation !== location) {
    setPanelLocation(location);
    setOpen(false);
  }
  // The page a link led to shows, so the breadcrumbs take back the room a
  // leaving panel kept.
  useLayoutEffect(() => {
    if (location !== undefined) {
      dialogRef.current?.removeAttribute("data-leaving");
    }
  }, [location]);
  let panelOpen: boolean = open;
  if (wide && storageKey !== undefined) {
    panelOpen = docked;
  }
  const dialogRef = useRef<HTMLDialogElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const titleId = useId();
  let closedBy: "any" | "closerequest" = "any";
  if (wide) {
    closedBy = "closerequest";
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }
    const modal = dialog.matches(":modal");
    if (!panelOpen) {
      if (dialog.open) {
        // The open panel hides its button, so focus inside it goes back to
        // the button once it shows again.
        const focusInside = dialog.contains(document.activeElement);
        dialog.close();
        if (focusInside) {
          toggleRef.current?.focus({ preventScroll: true });
        }
      }
    } else if (wide) {
      if (modal) {
        dialog.close();
      }
      // A docked panel must not take focus from the page beside it, but
      // opening it from its button, which it hides, moves focus to its
      // close button.
      const fromButton = document.activeElement === toggleRef.current;
      dialog.setAttribute("open", "");
      if (fromButton) {
        closeRef.current?.focus({ preventScroll: true });
      }
    } else if (!modal) {
      if (dialog.open) {
        dialog.close();
      }
      dialog.showModal();
    }
  }, [panelOpen, wide]);

  // The button takes focus, which closing the drawer returns to it, even
  // where a click doesn't focus a button, as in Safari.
  const toggle = useCallback((): void => {
    toggleRef.current?.focus({ preventScroll: true });
    dialogRef.current?.removeAttribute("data-leaving");
    slideFromNow(dialogRef.current);
    if (wide && storageKey !== undefined) {
      setDocked(storageKey, !docked);
    } else {
      setOpen(true);
    }
  }, [docked, storageKey, wide]);
  const close = useCallback((): void => {
    slideFromNow(dialogRef.current);
    if (wide && storageKey !== undefined) {
      setDocked(storageKey, false);
    } else {
      setOpen(false);
    }
  }, [storageKey, wide]);
  // A click beside the docked site panel closes it, unless a dialog is in
  // front; a click on a link keeps the breadcrumbs' room for its page. The
  // browser closes the drawer itself (closedby).
  useEffect(() => {
    if (!(panelOpen && wide && storageKey === undefined)) {
      return;
    }
    function closeFromBeside(event: PointerEvent): void {
      const { target } = event;
      if (
        !(target instanceof Node) ||
        dialogRef.current?.contains(target) === true ||
        document.querySelector(DIALOG_IN_FRONT) !== null
      ) {
        return;
      }
      const link = target.parentElement?.closest("a[href]");
      const plain = !(
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      );
      if (
        plain &&
        link instanceof HTMLAnchorElement &&
        dialogRef.current !== null
      ) {
        keepRoomFor(link, dialogRef.current);
      }
      close();
    }
    document.addEventListener("pointerdown", closeFromBeside, true);
    return (): void => {
      document.removeEventListener("pointerdown", closeFromBeside, true);
    };
  }, [close, panelOpen, storageKey, wide]);
  // Where the browser doesn't support closedby, a click beside the drawer
  // closes it all the same.
  const closeFromBackdrop = useCallback(
    (event: MouseEvent<HTMLDialogElement>): void => {
      if (onBackdrop(event)) {
        close();
      }
    },
    [close],
  );
  // The dialog can close itself on Escape, a click beside it or a link; the
  // panel follows. A panel the effect has opened again since stays open.
  const markClosed = useCallback((): void => {
    if (dialogRef.current?.open !== true) {
      close();
    }
  }, [close]);

  return (
    <>
      <Button
        aria-controls={panelId}
        aria-expanded={panelOpen}
        className={toggleClass}
        onClick={toggle}
        ref={toggleRef}
        title={title}
        variant="quiet"
      >
        <Icon name={icon} />
        <span className="sr-only">{title}</span>
      </Button>
      <dialog
        aria-labelledby={titleId}
        className={panelClass}
        closedby={closedBy}
        data-settling={settling}
        id={panelId}
        onCancel={slideOnCancel}
        onClick={closeFromBackdrop}
        onClose={markClosed}
        onKeyDown={containDrawerFocus}
        ref={dialogRef}
      >
        <div className="site-panel-heading">
          <Button
            aria-controls={panelId}
            aria-expanded={panelOpen}
            aria-label={closeLabel}
            className="panel-toggle panel-edge-tab site-panel-close"
            onClick={close}
            ref={closeRef}
            title={closeLabel}
            variant="quiet"
          >
            <Icon name={icon} />
          </Button>
          <h2 className="header-title" id={titleId}>
            {title}
          </h2>
        </div>
        {children}
      </dialog>
    </>
  );
}

function SitePanelShell({
  links,
  location,
}: {
  readonly links: ReactNode;
  readonly location?: string;
}): JSX.Element {
  return (
    <SidePanel
      title={SITE_PANEL_COPY.title}
      closeLabel={SITE_PANEL_COPY.close}
      location={location}
    >
      {links}
      <hr className="panel-rule" />
      <AppearanceChoices />
      <hr className="panel-rule" />
      <PanelLink href="/credits">{CREDITS_COPY.panelLink}</PanelLink>
    </SidePanel>
  );
}

// Pages whose header can persist across addresses close the panel when the
// address changes. The sign-in App Shell can render without reading the query.
function SitePanel({ links }: { readonly links: ReactNode }): JSX.Element {
  const pathname = usePathname();
  const search = useSearchParams();
  return (
    <SitePanelShell
      links={links}
      location={`${pathname}?${search.toString()}`}
    />
  );
}

export { PanelLink, SidePanel, SitePanel, SitePanelShell };
