import type { JSX } from "react";
import { GrimoirePage } from "./grimoire-hydration.fixture.tsx";

const GRIMOIRE_PANEL_LABELS = {
  label: "Grimoire panel",
  expand: "Open grimoire panel",
  collapse: "Close grimoire panel",
};
function grimoirePageFixture(): JSX.Element {
  return <GrimoirePage labels={GRIMOIRE_PANEL_LABELS} />;
}

function grimoirePage2Fixture({
  headerArrives,
}: {
  readonly headerArrives: Promise<void>;
}): JSX.Element {
  return (
    <GrimoirePage
      headerArrives={headerArrives}
      labels={GRIMOIRE_PANEL_LABELS}
    />
  );
}

export { GRIMOIRE_PANEL_LABELS, grimoirePage2Fixture, grimoirePageFixture };
