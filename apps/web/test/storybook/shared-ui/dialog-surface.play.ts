import type { StoryContext } from "storybook/internal/csf";
import { screen } from "storybook/test";
import {
  DIALOG_ROLE,
  TITLE,
} from "../../../stories/shared-ui/dialog-surface.fixture.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

async function checkLayout({
  args: { className },
}: StoryContext): Promise<void> {
  const surface = await screen.findByRole(DIALOG_ROLE, { name: TITLE });
  let rowGap = "12px";
  if (className === "gap-8") {
    rowGap = "32px";
  }
  const layout = getComputedStyle(surface);
  requireTestCondition(
    layout.position === "fixed",
    "Dialog uses fixed positioning",
  );
  requireTestCondition(
    layout.rowGap === rowGap,
    `Dialog gap is ${rowGap}, got ${layout.rowGap}`,
  );
}

export { checkLayout };
