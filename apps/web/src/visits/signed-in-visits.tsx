"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { type Clock, systemNow } from "@/clock.ts";
import type { UserId } from "@/ids.ts";
import { noteAddedDay } from "@/visits/added-days.ts";
import { reportVisit } from "@/visits/visit-report.ts";

// Mounted only in the signed-in header, keyed by account. A visible page
// entry, navigation, tab return or foreground interaction qualifies. There
// is no timer: leaving an idle page open cannot manufacture visiting days.
// The date here only suppresses duplicate traffic; the server dates and
// deduplicates every report. Failed reports can retry on the next event.
// The report leaves the page free to hydrate while it waits. A date a
// report adds is noted for the page, so a total on it counts today
// (added-days.ts); the page is not fetched again.
function SignedInVisits({
  account,
  clock = systemNow,
}: {
  readonly account: UserId;
  readonly clock?: Clock;
}): null {
  const pathname = usePathname();
  const reportedRef = useRef<string | undefined>(undefined);
  const pendingRef = useRef(false);

  useEffect(() => {
    if (
      pathname === "/login" ||
      pathname === "/signup" ||
      pathname === "/login/link"
    ) {
      return;
    }
    async function report(): Promise<void> {
      const date = clock().toISOString().slice(0, 10);
      if (
        document.visibilityState !== "visible" ||
        pendingRef.current ||
        reportedRef.current === date
      ) {
        return;
      }
      pendingRef.current = true;
      try {
        const answer = await reportVisit();
        if (answer.outcome !== "unrecorded") {
          reportedRef.current = date;
        }
        if (answer.outcome === "added") {
          noteAddedDay(account, answer.day);
        }
      } finally {
        pendingRef.current = false;
      }
    }
    function visit(): void {
      report().catch(() => undefined);
    }
    visit();
    document.addEventListener("visibilitychange", visit);
    document.addEventListener("pointerdown", visit);
    document.addEventListener("keydown", visit);
    window.addEventListener("focus", visit);
    window.addEventListener("pageshow", visit);
    return (): void => {
      document.removeEventListener("visibilitychange", visit);
      document.removeEventListener("pointerdown", visit);
      document.removeEventListener("keydown", visit);
      window.removeEventListener("focus", visit);
      window.removeEventListener("pageshow", visit);
    };
  }, [account, clock, pathname]);

  return null;
}

export { SignedInVisits };
