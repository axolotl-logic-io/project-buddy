/** @module-tag discoverability */
import type { StoryContext } from "storybook/internal/csf";
import { expect } from "storybook/test";
import { requireTestCondition } from "../../support/test-condition.ts";

async function checkWithoutMessage({ canvas }: StoryContext): Promise<void> {
  const live = canvas.getByRole("status");
  await expect(live).toBeEmptyDOMElement();
  const box = live.parentElement;
  requireTestCondition(
    box !== null && box.getBoundingClientRect().width > 1,
    "The status box stays visible with actions",
  );
  await expect(canvas.getByRole("button", { name: "Undo" })).toBeVisible();
}

export { checkWithoutMessage };
