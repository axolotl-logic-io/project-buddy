import type { JSX, ReactNode } from "react";
import { currentUser } from "@/auth/current-user.ts";
import type { Breadcrumb } from "@/components/breadcrumb.ts";
import { ReportExperienceTotal } from "@/components/experience/experience-feedback.tsx";
import {
  AccountLinks,
  PageHeader,
  VisitorLinks,
} from "@/components/page-header.tsx";
import { Trail } from "@/components/pending-page.tsx";
import { QuickAdd } from "@/components/quick-add.tsx";
import { SitePanel } from "@/components/site-panel.tsx";
import { HeaderTimer } from "@/components/timer/header-timer.tsx";
import { readFeedbackTotals } from "@/experience/experience-store.ts";
import { listQuickAddQuests, saveQuickAdd } from "@/lists/quick-add-actions.ts";
import { SignedInVisits } from "@/visits/signed-in-visits.tsx";

interface HeaderAccount {
  readonly links: JSX.Element;
  readonly feedback: JSX.Element;
  readonly timer?: JSX.Element;
}

async function readHeaderAccount(): Promise<HeaderAccount> {
  const user = await currentUser();
  if (user === undefined) {
    return { links: <VisitorLinks />, feedback: <ReportExperienceTotal /> };
  }
  const totals = await readFeedbackTotals(user.id);
  return {
    timer: <HeaderTimer account={user.id} key={user.id} />,
    links: (
      <AccountLinks
        quickAdd={
          <QuickAdd loadAction={listQuickAddQuests} saveAction={saveQuickAdd} />
        }
        rites={user.ritesEnabled}
      />
    ),
    feedback: (
      <>
        <ReportExperienceTotal snapshot={{ user: user.id, ...totals }} />
        <SignedInVisits account={user.id} key={user.id} />
      </>
    ),
  };
}

// Attach the page trail and the Site panel for the current session.
async function SignedInHeader({
  breadcrumbs,
  compactTitle = false,
}: {
  readonly breadcrumbs?: readonly Breadcrumb[];
  readonly compactTitle?: boolean;
} = {}): Promise<JSX.Element> {
  const { links, feedback, timer } = await readHeaderAccount();
  let trail: ReactNode;
  if (breadcrumbs !== undefined) {
    trail = <Trail items={breadcrumbs} compactTitle={compactTitle} />;
  }
  return (
    <>
      <PageHeader
        panel={<SitePanel links={links} />}
        trail={trail}
        timer={timer}
      />
      {feedback}
    </>
  );
}

// The sign-in App Shell can show without waiting for the account read.
async function SignInHeaderAccount(): Promise<JSX.Element> {
  const { links, feedback } = await readHeaderAccount();
  return (
    <>
      {links}
      {feedback}
    </>
  );
}

export { SignedInHeader, SignInHeaderAccount };
