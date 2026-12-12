import { describe, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { ExportPage } from "@/components/essay/export-page.tsx";
import { NODE_ID } from "@/essays/outline.ts";
import { LIST_ID } from "@/lists/list.ts";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import { named } from "../../support/stable/named.ts";

describe("essay export", () => {
  test("the topic headings switch updates the preview with keyboard and label activation", async () => {
    const topic = "Floods";
    await render(
      <ExportPage
        address={{
          questId: questIdFixture(),
          essayId: LIST_ID.parse(crypto.randomUUID()),
        }}
        essay={{
          title: "River towns",
          body: [
            {
              id: NODE_ID.parse(crypto.randomUUID()),
              kind: "topic",
              depth: 1,
              text: topic,
            },
            {
              id: NODE_ID.parse(crypto.randomUUID()),
              kind: "paragraph",
              text: "The river rose each spring.",
            },
          ],
          omitted: [],
          worksCited: [],
        }}
      />,
    );

    const setting = page.getByRole(
      ...named("switch", ESSAY_COPY.topicHeadings),
    );
    const preview = page.getByRole(...named("tabpanel", ESSAY_COPY.rich));
    const heading = preview.getByText(topic, { exact: true });

    await expect.element(setting).not.toBeChecked();
    await expect.element(heading).not.toBeInTheDocument();

    setting.element().focus();
    await userEvent.keyboard(" ");

    await expect.element(setting).toBeChecked();
    await expect.element(heading).toBeVisible();

    await page.getByText(ESSAY_COPY.topicHeadings, { exact: true }).click();

    await expect.element(setting).not.toBeChecked();
    await expect.element(heading).not.toBeInTheDocument();
  });
});
