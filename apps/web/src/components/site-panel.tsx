"use client";

import Link from "next/link";
import {
  type JSX,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { AppearanceChoices } from "@/components/appearance-choices.tsx";
import { slideFromNow } from "@/components/panel-slide.ts";
import { SidePanel } from "@/components/side-panel.tsx";
import { usePanelLocation } from "@/components/use-panel-location.ts";
import { useWideScreen } from "@/components/use-wide-screen.ts";
import { CREDITS_COPY } from "@/ui/copy/credits.ts";
import { SITE_PANEL_COPY } from "@/ui/copy/site.ts";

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

// A dialog like Quick Add can sit in front of the docked site panel.
const DIALOG_IN_FRONT = "[role=dialog][data-state=open]";

function SitePanelShell({
  links,
  location,
}: {
  readonly links: ReactNode;
  readonly location?: string;
}): JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wide = useWideScreen();
  const [openedAt, setOpenedAt] = useState<
    { readonly location: string | undefined } | undefined
  >(undefined);
  const open = openedAt !== undefined && openedAt.location === location;
  if (openedAt !== undefined && !open) {
    setOpenedAt(undefined);
  }
  useLayoutEffect(() => {
    if (location !== undefined) {
      dialogRef.current?.removeAttribute("data-leaving");
    }
  }, [location]);

  const changeOpen = useCallback(
    (next: boolean): void => {
      if (next) {
        dialogRef.current?.removeAttribute("data-leaving");
        setOpenedAt({ location });
      } else {
        setOpenedAt(undefined);
      }
    },
    [location],
  );

  // A click beside the docked site panel closes it unless a dialog is in
  // front. A link keeps the breadcrumbs' room until its page shows.
  useEffect(() => {
    if (!(open && wide)) {
      return;
    }
    function closeFromBeside(event: PointerEvent): void {
      const { target } = event;
      const dialog = dialogRef.current;
      if (
        dialog === null ||
        !(target instanceof Node) ||
        dialog.contains(target) ||
        document.querySelector(DIALOG_IN_FRONT) !== null
      ) {
        return;
      }
      const link = target.parentElement?.closest("a[href]");
      if (
        link instanceof HTMLAnchorElement &&
        event.button === 0 &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        !event.altKey
      ) {
        keepRoomFor(link, dialog);
      }
      slideFromNow(dialog);
      setOpenedAt(undefined);
    }
    document.addEventListener("pointerdown", closeFromBeside, true);
    return (): void => {
      document.removeEventListener("pointerdown", closeFromBeside, true);
    };
  }, [open, wide]);

  return (
    <SidePanel
      className="site-panel"
      dialogRef={dialogRef}
      triggerClassName="site-panel-toggle"
      side="left"
      open={open}
      wide={wide}
      onOpenChange={changeOpen}
      openLabel={SITE_PANEL_COPY.title}
      closeLabel={SITE_PANEL_COPY.close}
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
  const location = usePanelLocation();
  return <SitePanelShell links={links} location={location} />;
}

export { PanelLink, SitePanel, SitePanelShell };
