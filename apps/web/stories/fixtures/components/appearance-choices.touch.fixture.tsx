import type { JSX } from "react";
import { AppearanceChoices } from "@/client/features/appearance/appearance-choices.tsx";

function appearanceChoicesFixture(): JSX.Element {
  return <AppearanceChoices settings={true} />;
}

export { appearanceChoicesFixture };
