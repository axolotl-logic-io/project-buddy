// Biome finds no Suspense among react's named exports, so the page reads it
// from the default export.
import React, { type ReactNode, use } from "react";
import type { Breadcrumb } from "@/components/breadcrumb.ts";
import { HeaderPanel } from "@/components/header-panel-control.tsx";
import { PageHeader } from "@/components/page-header.tsx";
import { QuestSidePanel } from "@/components/quest-side-panel.tsx";
import { TrailBand } from "@/components/trail-band.tsx";

const QUEST_TITLE = "Travel";
const QUEST_TRAIL: readonly Breadcrumb[] = [{ label: QUEST_TITLE }];
const QUEST_PANEL = "Members";
const QUEST_OVERVIEW = "Overview";

// Its children, which the browser hydrates only once `until` settles, as
// it does a part of the page whose HTML arrives later.
function HydratedAfter({
  until,
  children,
}: {
  readonly until: Promise<void> | undefined;
  readonly children: ReactNode;
}): ReactNode {
  if (until !== undefined) {
    use(until);
  }
  return children;
}

// A quest page's header and content, each in its own boundary, with the
// quest panel's labels. In the browser, the header hydrates once
// `headerArrives` settles.
function QuestPage({
  labels,
  headerArrives,
}: {
  readonly labels: Parameters<typeof QuestSidePanel>[0]["labels"];
  readonly headerArrives?: Promise<void>;
}): ReactNode {
  return (
    <HeaderPanel>
      <React.Suspense>
        <HydratedAfter until={headerArrives}>
          <PageHeader trail={<TrailBand items={QUEST_TRAIL} />} />
        </HydratedAfter>
      </React.Suspense>
      <React.Suspense>
        <main>
          <QuestSidePanel labels={labels} panel={<p>{QUEST_PANEL}</p>}>
            <p>{QUEST_OVERVIEW}</p>
          </QuestSidePanel>
        </main>
      </React.Suspense>
    </HeaderPanel>
  );
}

export { QuestPage };
