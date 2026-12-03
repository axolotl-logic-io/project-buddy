"use client";

import type { JSX } from "react";
import type { UserId } from "@/ids.ts";
import { formatCount } from "@/ui/copy/count.ts";
import { PROFILE_COPY } from "@/ui/copy/profile.ts";
import { useSignedInDays } from "@/visits/added-days.ts";
import type { SignedInDays } from "@/visits/signed-in-days-store.ts";

// account's Days signed in, as rendered, counting a date this page's visit
// report added since.
function SignedInDaysCard({
  account,
  days: rendered,
}: {
  readonly account: UserId;
  readonly days: SignedInDays;
}): JSX.Element {
  const days = useSignedInDays(account, rendered);
  return (
    <section
      aria-label={PROFILE_COPY.daysHeading}
      className="signed-in-days-card"
    >
      <h2 className="font-bold font-heading text-section-heading">
        {PROFILE_COPY.daysHeading}
      </h2>
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <strong className="font-bold font-heading text-site-title-wide tabular-nums">
          {formatCount(days.total)}
        </strong>{" "}
        <span>{PROFILE_COPY.daysUnit(days.total)}</span>
      </p>
      <p>{PROFILE_COPY.daysExplanation}</p>
      <p className="text-muted text-sm">
        {PROFILE_COPY.daysTracking(days.trackedSince)}
      </p>
    </section>
  );
}

export { SignedInDaysCard };
