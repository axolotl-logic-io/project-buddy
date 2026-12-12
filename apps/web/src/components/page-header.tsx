import type { JSX, ReactNode } from "react";
import { HeaderPanelControl } from "@/components/header-panel-control.tsx";
import { PageChangeBand } from "@/components/page-change-band.tsx";
import { PanelLink, SitePanel } from "@/components/site-panel.tsx";
import { PanelLabel, PanelRule } from "@/components/ui/panel-section.tsx";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LOGIN_COPY } from "@/ui/copy/login.ts";
import { PROFILE_COPY } from "@/ui/copy/profile.ts";
import { QUESTS_COPY } from "@/ui/copy/quests.ts";
import { SETTINGS_COPY } from "@/ui/copy/settings.ts";
import { SIGNUP_COPY } from "@/ui/copy/signup.ts";
import { SITE_PANEL_COPY } from "@/ui/copy/site.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

// The ids of the site panel's two groups' names. The header is on every
// page once, so they are unique.
const PLACES_LABEL_ID = "site-panel-places";
const YOU_LABEL_ID = "site-panel-you";

// The places in the site panel, in order, and who may open each: anyone or
// a signed-in user.
const PLACES: readonly {
  readonly href: string;
  readonly label: string;
  readonly opens: "anyone" | "signed-in";
}[] = [
  { href: "/", label: HOME_COPY.headerLink, opens: "signed-in" },
  { href: "/quests", label: QUESTS_COPY.headerLink, opens: "signed-in" },
  { href: "/timer", label: TIMER_COPY.panelLink, opens: "anyone" },
  { href: "/badlands", label: FIGHTS_COPY.badlands, opens: "signed-in" },
];

// Visitors see public places. Signed-in users see all places.
function Places({ signedIn }: { readonly signedIn: boolean }): JSX.Element {
  const shown = PLACES.filter(({ opens }) => signedIn || opens === "anyone");
  return (
    <>
      <PanelLabel id={PLACES_LABEL_ID}>
        {SITE_PANEL_COPY.placesLabel}
      </PanelLabel>
      <ul aria-labelledby={PLACES_LABEL_ID} className="flex flex-col">
        {shown.map(({ href, label }) => (
          <li key={href}>
            <PanelLink href={href}>{label}</PanelLink>
          </li>
        ))}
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
      {quickAdd !== undefined && <PanelRule />}
      <Places signedIn={true} />
      <PanelRule />
      <PanelLabel id={YOU_LABEL_ID}>{SITE_PANEL_COPY.youLabel}</PanelLabel>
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

// Public destinations and account links for visitors.
function VisitorLinks(): JSX.Element {
  return (
    <nav aria-label={SITE_PANEL_COPY.title} className="flex flex-col">
      <Places signedIn={false} />
      <PanelRule />
      <PanelLabel id={YOU_LABEL_ID}>{SITE_PANEL_COPY.youLabel}</PanelLabel>
      <ul aria-labelledby={YOU_LABEL_ID} className="flex flex-col">
        <li>
          <PanelLink href="/signup">{LOGIN_COPY.signUpLink}</PanelLink>
        </li>
        <li>
          <PanelLink href="/login">{SIGNUP_COPY.signInLink}</PanelLink>
        </li>
      </ul>
    </nav>
  );
}

// Every page has a site panel, including public pages and the not-found
// page.
const VISITOR_PANEL: JSX.Element = <SitePanel links={<VisitorLinks />} />;

function PageHeader({
  panel = VISITOR_PANEL,
  trail,
  timer,
}: {
  readonly panel?: ReactNode;
  readonly trail?: ReactNode;
  readonly timer?: ReactNode;
}): JSX.Element {
  return (
    <header className="page-header sticky top-0 z-20 timer-focus:hidden shadow-raised">
      <PageChangeBand>
        {panel}
        {trail}
        {timer}
        <HeaderPanelControl className="absolute inset-y-0 end-0 empty:hidden has-[.quest-sidebar-expand]:w-panel-tab-width" />
      </PageChangeBand>
    </header>
  );
}

export { AccountLinks, PageHeader, VisitorLinks };
