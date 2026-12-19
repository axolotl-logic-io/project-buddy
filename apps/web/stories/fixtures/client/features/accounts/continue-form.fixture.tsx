import type { JSX } from "react";
import { ContinueForm } from "@/client/features/accounts/continue-form.tsx";

function continueFormFixture({
  TIME_ZONES,
}: {
  readonly TIME_ZONES: readonly string[];
}): JSX.Element {
  return (
    <ContinueForm
      token="verification"
      destination="/library"
      signup={true}
      timeZones={TIME_ZONES}
    />
  );
}

function continueForm2Fixture({
  TIME_ZONES,
}: {
  readonly TIME_ZONES: readonly string[];
}): JSX.Element {
  return (
    <ContinueForm
      token="login"
      destination={undefined}
      signup={false}
      timeZones={TIME_ZONES}
    />
  );
}

function continueForm3Fixture({
  TIME_ZONES,
}: {
  readonly TIME_ZONES: readonly string[];
}): JSX.Element {
  return (
    <ContinueForm
      token="verification"
      destination={undefined}
      signup={true}
      timeZones={TIME_ZONES}
    />
  );
}

export { continueForm2Fixture, continueForm3Fixture, continueFormFixture };
