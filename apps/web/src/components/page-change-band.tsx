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
import { usePagePending } from "@/components/pending-page-context.ts";
import { useSettling } from "@/components/use-hydrated.ts";
import { subscribeToPageChanges } from "@/instrumentation-client.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";

// Anything else on the page that is loading marks itself aria-busy, such as
// a busy button or a loading skeleton.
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

// The trail band's loading animation, which runs while a page changes or
// first loads, and whenever anything else on the page is loading.
function PageChangeBand({
  children,
  loading,
}: {
  readonly children: ReactNode;
  readonly loading: boolean | undefined;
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
      root.setProperty(
        "--page-header-height",
        `${element.offsetHeight.toString(10)}px`,
      );
      root.setProperty(
        "--panel-tab-height",
        `${element.clientHeight.toString(10)}px`,
      );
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

  const [changingPage, setChangingPage] = useOptimistic(false);
  useEffect(
    () =>
      subscribeToPageChanges(() => {
        setChangingPage(true);
      }),
    [setChangingPage],
  );

  const pagePending = usePagePending();
  const loadingElsewhere = useSyncExternalStore(
    subscribeToBusy,
    busyElsewhere,
    busyOnServer,
  );
  let busy: true | undefined;
  if (loading === true || changingPage || pagePending) {
    busy = true;
  }
  // The animation runs for both; only a page change marks the band busy
  // and says so, since what else is loading says so itself.
  let animating: "" | undefined;
  if (busy === true || loadingElsewhere) {
    animating = "";
  }

  return (
    <section
      aria-busy={busy}
      aria-label={SITE_COPY.breadcrumbs}
      className="trail-band"
      data-loading={animating}
      data-settling={settling}
      ref={bandRef}
    >
      {children}
      <div className="trail-loading" role="status">
        <span className="sr-only">{busy === true && SITE_COPY.loading}</span>
      </div>
    </section>
  );
}

export { PageChangeBand };
