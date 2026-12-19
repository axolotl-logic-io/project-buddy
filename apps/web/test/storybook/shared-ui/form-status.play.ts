import type { StoryContext } from "storybook/internal/csf";
import { expect } from "storybook/test";
import { SAVED } from "../../../stories/shared-ui/form-status.fixture.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

async function checkAfterSaving({
  canvas,
  userEvent,
}: StoryContext): Promise<void> {
  const live = canvas.getByRole("status");
  await expect(live).toBeEmptyDOMElement();
  const box = live.parentElement;
  requireTestCondition(
    box !== null,
    "The live region sits inside the status box",
  );
  requireTestCondition(
    box.getBoundingClientRect().width <= 1,
    "The empty status box stays visually hidden",
  );

  await userEvent.click(canvas.getByRole("button", { name: "Save changes" }));

  requireTestCondition(
    canvas.getByRole("status") === live,
    "The same live region stays mounted",
  );
  await expect(live).toHaveTextContent(SAVED);
  requireTestCondition(
    box.getBoundingClientRect().width > 1,
    "The status box is visible after saving",
  );
}

export { checkAfterSaving };
