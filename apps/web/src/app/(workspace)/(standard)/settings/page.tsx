import type { Metadata } from "next";
import type { JSX } from "react";
import { timeZoneChoices } from "@/accounts/time-zone.ts";
import { requireUser } from "@/auth/current-user.ts";
import { AppearanceChoices } from "@/components/appearance-choices.tsx";
import { SoundChoices } from "@/components/sound-choices.tsx";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { FEATURES_COPY } from "@/ui/copy/features.ts";
import { SETTINGS_COPY } from "@/ui/copy/settings.ts";
import { SOUNDS_COPY } from "@/ui/copy/sounds.ts";
import { WORKSPACES_COPY } from "@/ui/copy/workspaces.ts";
import { FeaturesForm } from "./features-form.tsx";
import { SettingsSection } from "./settings-section.tsx";
import { SignOutButtons } from "./sign-out-buttons.tsx";
import { TimeZoneForm } from "./time-zone-form.tsx";

const APPEARANCE_ID = "appearance";
const SOUNDS_ID = "sounds";
const TIME_ZONE_ID = "time-zone";
const FEATURES_ID = "features";
const SECURITY_ID = "security";

export const metadata: Metadata = { title: SETTINGS_COPY.title };

// All preferences stay visible, including bookmarked sections and payment
// feedback. A visitor, or a session that has ended, goes to sign in.
export default async function SettingsPage(): Promise<JSX.Element> {
  const user = await requireUser();
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SettingsSection id={APPEARANCE_ID} heading={WORKSPACES_COPY.appearance}>
        <AppearanceChoices settings={true} />
      </SettingsSection>
      <SettingsSection id={SOUNDS_ID} heading={SOUNDS_COPY.heading}>
        <SoundChoices settings={true} />
      </SettingsSection>
      <SettingsSection id={TIME_ZONE_ID} heading={ACCOUNT_COPY.timeZoneHeading}>
        <TimeZoneForm saved={user.timeZone} choices={timeZoneChoices()} />
      </SettingsSection>
      <SettingsSection id={FEATURES_ID} heading={FEATURES_COPY.heading}>
        <FeaturesForm ritesEnabled={user.ritesEnabled} />
      </SettingsSection>
      <SettingsSection
        id={SECURITY_ID}
        heading={WORKSPACES_COPY.security}
        spacing="gap-4"
      >
        <SignOutButtons />
      </SettingsSection>
    </div>
  );
}
