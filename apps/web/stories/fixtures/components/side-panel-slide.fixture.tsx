import type { JSX } from "react";
import { GrimoireSidePanel } from "@/client/features/grimoires/grimoire-side-panel.tsx";
import { HeaderPanel } from "@/client/features/site/header-panel-control.tsx";
import { PageHeader } from "@/client/features/site/page-header.tsx";
import { SitePanel } from "@/client/features/site/site-panel.tsx";
import { TimerSidePanel } from "@/client/features/timer/timer-side-panel.tsx";
import { TrailBand } from "@/server/views/site/trail-band.tsx";
import type { Breadcrumb } from "@/shared/presentation/breadcrumb.ts";
import { TimerLayout } from "@/shared/presentation/timer/timer-layout.tsx";
import { inPageFrame } from "../app/page-frame.fixture.tsx";

const GRIMOIRES_LINK = "Library";

const PAGE_TEXT = "The page";

const GRIMOIRE_TITLE = "Fox quest";

const GRIMOIRE_TRAIL: readonly Breadcrumb[] = [{ label: GRIMOIRE_TITLE }];

const GRIMOIRE_PANEL_LABELS = {
  label: "Grimoire panel",
  expand: "Open grimoire panel",
  collapse: "Close grimoire panel",
};

const PANEL_TEXT = "Members";

const OVERVIEW_TEXT = "Overview";
function sidePanelSlideFixture(): JSX.Element {
  return (
    <>
      <PageHeader
        panel={<SitePanel links={<a href="/library">{GRIMOIRES_LINK}</a>} />}
      />
      <main>
        <p>{PAGE_TEXT}</p>
      </main>
    </>
  );
}

function headerPanelFixture(): JSX.Element {
  return (
    <HeaderPanel>
      <PageHeader
        showTimerPanel={false}
        trail={<TrailBand items={GRIMOIRE_TRAIL} />}
      />
      {inPageFrame(
        <GrimoireSidePanel
          labels={GRIMOIRE_PANEL_LABELS}
          panel={<a href="/library">{PANEL_TEXT}</a>}
        >
          <p>{OVERVIEW_TEXT}</p>
        </GrimoireSidePanel>,
      )}
    </HeaderPanel>
  );
}

function headerPanel2Fixture(): JSX.Element {
  return (
    <HeaderPanel>
      <PageHeader
        showTimerPanel={false}
        trail={
          <TrailBand
            items={[
              {
                label: "Timer",
                action: <TimerSidePanel kind="timer" />,
              },
            ]}
          />
        }
      />
      {inPageFrame(
        <TimerLayout>
          <p>{PAGE_TEXT}</p>
        </TimerLayout>,
      )}
    </HeaderPanel>
  );
}

export {
  GRIMOIRE_PANEL_LABELS,
  headerPanel2Fixture,
  headerPanelFixture,
  OVERVIEW_TEXT,
  PAGE_TEXT,
  PANEL_TEXT,
  sidePanelSlideFixture,
};
