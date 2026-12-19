import type { JSX } from "react";
import { AppearanceChoices } from "@/client/features/appearance/appearance-choices.tsx";
import { SitePanel } from "@/client/features/site/site-panel.tsx";
import { SignInPanel } from "@/server/views/accounts/sign-in-panel.tsx";
import { SITE_COPY } from "@/shared/presentation/copy/site.ts";

function appearanceChoicesFixture(): JSX.Element {
  return (
    <>
      <SitePanel links={null} />
      <SignInPanel intro={SITE_COPY.name}>{null}</SignInPanel>
    </>
  );
}

function appearanceChoices2Fixture(): JSX.Element {
  return <AppearanceChoices settings={true} />;
}

export { appearanceChoices2Fixture, appearanceChoicesFixture };
