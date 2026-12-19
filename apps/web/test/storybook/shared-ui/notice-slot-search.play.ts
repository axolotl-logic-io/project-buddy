import type { StoryContext } from "storybook/internal/csf";
import { expect } from "storybook/test";
import { nextRenderingUpdate, settle } from "../../support/stable/in-page.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

async function checkNarrowingResults({
  canvas,
  userEvent,
}: StoryContext): Promise<void> {
  const end = canvas.getByText("End of results");
  await settle();
  const { top } = end.getBoundingClientRect();
  await userEvent.click(
    canvas.getByRole("button", { name: "Show matching spells" }),
  );

  await expect(
    canvas.queryByText("Read about mountains"),
  ).not.toBeInTheDocument();
  await nextRenderingUpdate();
  requireTestCondition(
    end.getBoundingClientRect().top < top,
    "The slot shrinks to fit the matching results",
  );
}

export { checkNarrowingResults };
