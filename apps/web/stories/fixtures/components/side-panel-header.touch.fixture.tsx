import type { JSX } from "react";
import { PageHeader } from "@/client/features/site/page-header.tsx";
import { SitePanel } from "@/client/features/site/site-panel.tsx";

const GRIMOIRES_LINK = "Library";
function pageHeaderFixture(): JSX.Element {
  return (
    <PageHeader
      panel={<SitePanel links={<a href="/library">{GRIMOIRES_LINK}</a>} />}
    />
  );
}

export { pageHeaderFixture };
