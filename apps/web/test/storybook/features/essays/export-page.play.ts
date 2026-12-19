/** @module-tag keyboard-focus */
import type { StoryContext } from "storybook/internal/csf";
import { expect, within } from "storybook/test";
import { ESSAY_COPY } from "@/shared/presentation/copy/essay.ts";

const SECTION = "Floods";

async function checkSectionHeadings({
  canvas,
  userEvent,
}: StoryContext): Promise<void> {
  const setting = canvas.getByRole("switch", {
    name: ESSAY_COPY.sectionHeadings,
  });
  const previewPanel = within(
    canvas.getByRole("tabpanel", { name: ESSAY_COPY.rich }),
  );
  function heading(): HTMLElement | null {
    return previewPanel.queryByText(SECTION, { exact: true });
  }

  await expect(setting).not.toBeChecked();
  await expect(heading()).not.toBeInTheDocument();

  setting.focus();
  await expect(setting).toHaveFocus();
  await userEvent.keyboard(" ");

  await expect(setting).toBeChecked();
  await expect(heading()).toBeVisible();

  await userEvent.click(
    canvas.getByText(ESSAY_COPY.sectionHeadings, { exact: true }),
  );

  await expect(setting).not.toBeChecked();
  await expect(heading()).not.toBeInTheDocument();
}

export { checkSectionHeadings };
