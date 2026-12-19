/** @module-tag visual-pointer */
import type { StoryContext } from "storybook/internal/csf";
import { expect } from "storybook/test";

async function checkInlineBorder({ canvas }: StoryContext): Promise<void> {
  await expect(canvas.getByRole("alert")).toHaveStyle({
    borderTopWidth: "0px",
  });
}

async function checkBoxed({ canvas }: StoryContext): Promise<void> {
  await expect(canvas.getByRole("alert")).toHaveStyle({
    borderTopWidth: "1px",
  });
}

export { checkBoxed, checkInlineBorder };
