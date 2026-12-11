"use client";

import {
  type JSX,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useSyncExternalStore,
} from "react";
import { useSettling } from "@/components/use-hydrated.ts";
import { subscribeToPageChanges } from "@/instrumentation-client.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";

// Controls mark themselves aria-busy while they work.
const BUSY_ELSEWHERE = '[aria-busy="true"]:not(.trail-band)';

function subscribeToBusy(notify: () => void): () => void {
  const observer = new MutationObserver(notify);
  observer.observe(document.body, {
    attributeFilter: ["aria-busy"],
    childList: true,
    subtree: true,
  });
  return (): void => {
    observer.disconnect();
  };
}

function busyElsewhere(): boolean {
  return document.querySelector(BUSY_ELSEWHERE) !== null;
}

function busyOnServer(): boolean {
  return false;
}

// The trail band's loading animation runs during navigation and while another
// control on the page is busy.
function PageChangeBand({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  const bandRef = useRef<HTMLElement>(null);
  // The header's measurements are on the page once it has hydrated.
  const settling = useSettling();

  // Message jumps clear the pinned header, and the panel controls match
  // the breadcrumb row even when the page title wraps.
  useLayoutEffect(() => {
    const band = bandRef.current;
    if (band === null) {
      return;
    }
    const element = band;
    const root = document.documentElement.style;
    function measure(): void {
      root.setProperty("--page-header-height", `${element.offsetHeight}px`);
      root.setProperty("--panel-tab-height", `${element.clientHeight}px`);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(band, { box: "border-box" });
    measure();
    return (): void => {
      observer.disconnect();
      root.removeProperty("--page-header-height");
      root.removeProperty("--panel-tab-height");
    };
  }, []);

  const [changingPage, setChangingPage] = useOptimistic<boolean>(false);
  useEffect(
    () =>
      subscribeToPageChanges(() => {
        setChangingPage(true);
      }),
    [setChangingPage],
  );

  const loadingElsewhere = useSyncExternalStore(
    subscribeToBusy,
    busyElsewhere,
    busyOnServer,
  );
  let busy: true | undefined;
  if (changingPage) {
    busy = true;
  }
  // The animation runs for both; only a page change marks the band busy
  // and says so, since what else is loading says so itself.
  let animating: "" | undefined;
  if (busy === true || loadingElsewhere) {
    animating = "";
  }

  return (
    <>
      <section
        aria-busy={busy}
        aria-label={SITE_COPY.breadcrumbs}
        className="trail-band trail-end bg-(image:--trail-decoration) has-[:is(.quest-sidebar-expand,.timer-panel)]:trail-end-tab lg:has-[.timer-panel[open]]:trail-end-timer-dock lg:has-[.quest-sidebar-expand[aria-expanded=true]]:trail-end-dock relative flex min-h-(--trail-band-min-height) min-w-0 items-center border-line border-b bg-trail-surface py-(--trail-band-padding) text-foreground"
        data-trail-band=""
        data-loading={animating}
        data-settling={settling}
        ref={bandRef}
      >
        {children}
      </section>
      {/* A busy region can defer live announcements from its children. */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-(--line-width) z-1 h-trail-loading overflow-hidden [.trail-band[data-loading]+&]:after:block [.trail-band[data-loading]+&]:after:h-full [.trail-band[data-loading]+&]:after:w-trail-loading-mark [.trail-band[data-loading]+&]:after:bg-(--hud-gold) motion-safe:[.trail-band[data-loading]+&]:after:animate-trail-loading"
        role="status"
      >
        <span className="sr-only">{busy === true && SITE_COPY.loading}</span>
      </div>
    </>
  );
}

export { PageChangeBand };
