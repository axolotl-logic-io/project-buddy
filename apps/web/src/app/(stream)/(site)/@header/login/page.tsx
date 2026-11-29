import React, { type JSX } from "react";
import { CompletePageRefresh } from "@/app/(stream)/complete-page-refresh.tsx";
import { PageHeader } from "@/components/page-header.tsx";
import { SignInHeaderAccount } from "@/components/signed-in-header.tsx";
import { SitePanelShell } from "@/components/site-panel.tsx";

// The sign-in form, trail band and Site panel controls hydrate together.
// Account links can stream in while the band and panel stay interactive.
export default function SignInHeader(): JSX.Element {
  return (
    <PageHeader
      panel={
        <SitePanelShell
          links={
            <React.Suspense fallback={<CompletePageRefresh />}>
              <SignInHeaderAccount />
            </React.Suspense>
          }
        />
      }
    />
  );
}
