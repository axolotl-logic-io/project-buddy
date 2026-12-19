/** @module-tag visual-pointer */
import type { StoryContext } from "storybook/internal/csf";
import { screen, within } from "storybook/test";
import {
  CONFIRM,
  DIALOG_ROLE,
  OPEN,
  TITLE,
} from "../../../stories/shared-ui/confirm-dialog.fixture.ts";
import { paintOf, tokenColor } from "../../support/button-fill-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

async function checkConfirmColor({
  args: { tone },
  canvas,
  userEvent,
}: StoryContext): Promise<void> {
  await userEvent.click(canvas.getByRole("button", { name: OPEN }));
  const dialog = await screen.findByRole(DIALOG_ROLE, { name: TITLE });
  const button = within(dialog).getByRole("button", { name: CONFIRM });
  let fill = "action-fill";
  let text = "on-action";
  if (tone === "danger") {
    fill = "danger";
    text = "on-danger";
  }
  const paint = paintOf(button);
  requireTestCondition(
    paint.fill === tokenColor(fill),
    `Confirm uses --${fill} for its fill`,
  );
  requireTestCondition(
    paint.text === tokenColor(text),
    `Confirm uses --${text} for its text`,
  );
}

export { checkConfirmColor };
