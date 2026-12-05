import type { JSX, ReactNode } from "react";
import { HeaderPanelControl } from "@/components/header-panel-control.tsx";
import { PageChangeBand } from "@/components/page-change-band.tsx";
import { PanelLink, SitePanel } from "@/components/site-panel.tsx";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { PROFILE_COPY } from "@/ui/copy/profile.ts";
import { QUESTS_COPY } from "@/ui/copy/quests.ts";
import { SETTINGS_COPY } from "@/ui/copy/settings.ts";
import { SITE_PANEL_COPY } from "@/ui/copy/site.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

// The ids of the site panel's two groups' names. The header is on every
// page once, so they are unique.
const PLACES_LABEL_ID = "site-panel-places";
const YOU_LABEL_ID = "site-panel-you";

// The places in the site panel, in order, and whether each needs an
// account. A visitor gets only those anyone may open.
const PLACES: readonly {
  readonly href: string;
  readonly label: string;
  readonly signedInOnly: boolean;
}[] = [
  { href: "/", label: HOME_COPY.headerLink, signedInOnly: true },
  { href: "/quests", label: QUESTS_COPY.headerLink, signedInOnly: true },
  { href: "/grimoire", label: GRIMOIRE_COPY.heading, signedInOnly: true },
  { href: "/timer", label: TIMER_COPY.panelLink, signedInOnly: false },
  { href: "/badlands", label: FIGHTS_COPY.badlands, signedInOnly: true },
];

function Places({ signedIn }: { readonly signedIn: boolean }): JSX.Element {
  return (
    <>
      <p className="panel-label" id={PLACES_LABEL_ID}>
        {SITE_PANEL_COPY.placesLabel}
      </p>
      <ul aria-labelledby={PLACES_LABEL_ID} className="flex flex-col">
        {PLACES.filter(({ signedInOnly }) => signedIn || !signedInOnly).map(
          ({ href, label }) => (
            <li key={href}>
              <PanelLink href={href}>{label}</PanelLink>
            </li>
          ),
        )}
      </ul>
    </>
  );
}

// Quick Add, then signed-in destinations, grouped into Places and You.
function AccountLinks({
  quickAdd,
}: {
  readonly quickAdd?: ReactNode;
}): JSX.Element {
  return (
    <nav aria-label={SITE_PANEL_COPY.title} className="flex flex-col">
      {quickAdd}
      {quickAdd !== undefined && <hr className="panel-rule" />}
      <Places signedIn={true} />
      <hr className="panel-rule" />
      <p className="panel-label" id={YOU_LABEL_ID}>
        {SITE_PANEL_COPY.youLabel}
      </p>
      <ul aria-labelledby={YOU_LABEL_ID} className="flex flex-col">
        <li>
          <PanelLink href="/profile">{PROFILE_COPY.headerLink}</PanelLink>
        </li>
        <li>
          <PanelLink href="/activity-log">{HEALTH_COPY.logLink}</PanelLink>
        </li>
        <li>
          <PanelLink href="/settings">{SETTINGS_COPY.headerLink}</PanelLink>
        </li>
      </ul>
    </nav>
  );
}

// The same panel for a visitor, without the places that need an account.
function VisitorLinks(): JSX.Element {
  return (
    <nav aria-label={SITE_PANEL_COPY.title} className="flex flex-col">
      <Places signedIn={false} />
    </nav>
  );
}

// Every page has a site panel, including public pages and the not-found
// page.
const VISITOR_PANEL: JSX.Element = <SitePanel links={<VisitorLinks />} />;

function PageHeader({
  panel = VISITOR_PANEL,
  trail,
  loading,
  timer,
}: {
  readonly panel?: ReactNode;
  readonly trail?: ReactNode;
  readonly loading?: boolean;
  readonly timer?: ReactNode;
}): JSX.Element {
  return (
    <header className="page-header">
      <PageChangeBand loading={loading}>
        {panel}
        {trail}
        {timer}
        <HeaderPanelControl />
      </PageChangeBand>
    </header>
  );
}

function LoadingHeader(): JSX.Element {
  return <PageHeader loading={true} panel={null} />;
}

export { AccountLinks, LoadingHeader, PageHeader, VisitorLinks };
