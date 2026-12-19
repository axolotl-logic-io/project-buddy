import type { JSX } from "react";
import SettingsError from "@/app/settings/error.tsx";

function settingsErrorFixture({
  retry,
}: {
  readonly retry: () => void;
}): JSX.Element {
  return (
    <SettingsError error={new Error("Balance unavailable")} retry={retry} />
  );
}

export { settingsErrorFixture };
