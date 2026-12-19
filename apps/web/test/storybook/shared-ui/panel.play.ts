import type { StoryContext } from "storybook/internal/csf";
import { expect } from "storybook/test";
import {
  DESCRIPTION,
  ref,
  SECTION_LABEL,
} from "../../../stories/shared-ui/panel.fixture.ts";

function checkDefault({ canvas }: StoryContext): Promise<void> {
  return expect(ref.current).toBe(canvas.getByText(DESCRIPTION).parentElement);
}

async function checkSection({ canvas }: StoryContext): Promise<void> {
  await expect(
    canvas.getByRole("region", { name: SECTION_LABEL }),
  ).toHaveTextContent(DESCRIPTION);
}

export { checkDefault, checkSection };
