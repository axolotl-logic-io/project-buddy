// The pinned page header and its site panel in Chromium, WebKit and Firefox.
import type { JSX } from "react";
import {
  listQuickAddGrimoires,
  saveQuickAdd,
} from "@/actions/passages/quick-add-actions.ts";
import { QuickAdd } from "@/client/features/quick-add/quick-add.tsx";
import {
  AccountLinks,
  PageHeader,
} from "@/client/features/site/page-header.tsx";
import { SitePanel } from "@/client/features/site/site-panel.tsx";
import { TrailBand } from "@/server/views/site/trail-band.tsx";
import type { Breadcrumb } from "@/shared/presentation/breadcrumb.ts";
import { LIBRARY_COPY } from "@/shared/presentation/copy/library.ts";

const GRIMOIRES: Breadcrumb = { label: LIBRARY_COPY.name, href: "/library" };

const PAGE_TEXT = "The page";
function pageHeaderFixture({
  signedInPanel,
}: {
  readonly signedInPanel: () => JSX.Element;
}): JSX.Element {
  return <PageHeader panel={signedInPanel()} />;
}

function pageHeader2Fixture(): JSX.Element {
  return <PageHeader />;
}

function siteHeaderFixture({
  bandedHeader,
  LONG_NAME,
  PASSAGE_LINES,
}: {
  readonly bandedHeader: (items: readonly Breadcrumb[]) => JSX.Element;
  readonly LONG_NAME: string;
  readonly PASSAGE_LINES: string[];
}): JSX.Element {
  return (
    <>
      {bandedHeader([GRIMOIRES, { label: LONG_NAME }])}
      <main>
        {PASSAGE_LINES.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </main>
    </>
  );
}

function sitePanelFixture(): JSX.Element {
  return (
    <SitePanel
      links={
        <AccountLinks
          quickAdd={
            <QuickAdd
              loadAction={listQuickAddGrimoires}
              saveAction={saveQuickAdd}
            />
          }
        />
      }
    />
  );
}

function siteHeader2Fixture({
  signedInPanel,
}: {
  readonly signedInPanel: () => JSX.Element;
}): JSX.Element {
  return (
    <>
      <PageHeader panel={signedInPanel()} />
      <main>
        <p>{PAGE_TEXT}</p>
      </main>
    </>
  );
}

function pageHeader3Fixture({
  signedInPanel,
  items,
}: {
  readonly signedInPanel: () => JSX.Element;
  readonly items: readonly Breadcrumb[];
}): JSX.Element {
  return (
    <PageHeader panel={signedInPanel()} trail={<TrailBand items={items} />} />
  );
}

export {
  GRIMOIRES,
  PAGE_TEXT,
  pageHeader2Fixture,
  pageHeader3Fixture,
  pageHeaderFixture,
  siteHeader2Fixture,
  siteHeaderFixture,
  sitePanelFixture,
};
