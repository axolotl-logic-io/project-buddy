/** @module-tag discoverability */
import type { StoryContext } from "storybook/internal/csf";
import { expect } from "storybook/test";
import {
  ICON_LABEL,
  ICON_TITLE,
} from "../../../stories/shared-ui/button.fixture.ts";

async function checkIcon({ canvas }: StoryContext): Promise<void> {
  const button = canvas.getByRole("button", { name: ICON_LABEL });
  await expect(button).not.toHaveAttribute("title");
}

async function checkIconWithTooltip({ canvas }: StoryContext): Promise<void> {
  const button = canvas.getByRole("button", { name: ICON_LABEL });
  await expect(button).toHaveAttribute("title", ICON_TITLE);
}

export { checkIcon, checkIconWithTooltip };
