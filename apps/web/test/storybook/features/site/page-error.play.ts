/** @module-tag feedback-recovery */
import type { StoryContext } from "storybook/internal/csf";
import { expect } from "storybook/test";
import { userMessage } from "@/shared/contracts/app-error.ts";
import { PROBLEMS_COPY } from "@/shared/presentation/copy/problems.ts";
import { ERROR_CASE } from "../../../../stories/features/site/page-error.fixture.ts";
import { requireTestCondition } from "../../../support/test-condition.ts";

async function checkDefault({ canvas }: StoryContext): Promise<void> {
  await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent(
    PROBLEMS_COPY.errorHeading,
  );
  await expect(canvas.getByRole("alert")).toHaveTextContent(
    PROBLEMS_COPY.unknownError,
  );
  const headings = canvas.getAllByText(PROBLEMS_COPY.errorHeading, {
    exact: false,
  });
  requireTestCondition(
    headings.length === 1,
    "The page says something went wrong once",
  );
}

async function checkRecognisedFailure({ canvas }: StoryContext): Promise<void> {
  await expect(canvas.getByRole("alert")).toHaveTextContent(
    userMessage(ERROR_CASE),
  );
}

export { checkDefault, checkRecognisedFailure };
