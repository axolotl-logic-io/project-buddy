import type { StoryContext } from "storybook/internal/csf";
import { expect } from "storybook/test";
import { SITE_COPY } from "@/shared/presentation/copy/site.ts";
import { TALLIES_COPY } from "@/shared/presentation/copy/tallies.ts";
import { FOLLOWING_CONTENT } from "../../../stories/shared-ui/notice-slot.fixture.ts";
import { nextRenderingUpdate, settle } from "../../support/stable/in-page.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

function followingTop(canvas: StoryContext["canvas"]): number {
  return canvas.getByText(FOLLOWING_CONTENT).getBoundingClientRect().top;
}

async function checkReplacingForm({
  canvas,
  userEvent,
}: StoryContext): Promise<void> {
  await settle();
  const top = followingTop(canvas);
  await userEvent.click(
    canvas.getByRole("button", { name: TALLIES_COPY.save }),
  );

  await expect(canvas.getByRole("status")).toHaveTextContent(
    TALLIES_COPY.saved,
  );
  await nextRenderingUpdate();
  requireTestCondition(
    followingTop(canvas) === top,
    "Content after the notice slot stays in place",
  );
}

async function checkDismissingFeedback({
  canvas,
  userEvent,
}: StoryContext): Promise<void> {
  await settle();
  const top = followingTop(canvas);
  await userEvent.click(
    canvas.getByRole("button", { name: SITE_COPY.closeNotification }),
  );

  await expect(canvas.getByRole("status")).toBeEmptyDOMElement();
  await nextRenderingUpdate();
  requireTestCondition(
    followingTop(canvas) === top,
    "Content after the notice slot stays in place",
  );
}

export { checkDismissingFeedback, checkReplacingForm };
