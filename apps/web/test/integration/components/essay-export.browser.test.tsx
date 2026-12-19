import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { ESSAY_COPY } from "@/shared/presentation/copy/essay.ts";
import { exportPageFixture } from "../../../stories/features/essays/export-page.fixture.tsx";
import { named } from "../../support/stable/named.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

describe("essay export", () => {
  test("copying rich text puts the title, headings, paragraphs and italic works on the clipboard as formatted HTML", async () => {
    const write = vi.spyOn(navigator.clipboard, "write").mockResolvedValue();
    await render(exportPageFixture());
    await page.getByText(ESSAY_COPY.sectionHeadings, { exact: true }).click();

    await page.getByRole(...named("button", ESSAY_COPY.copy)).click();

    await expect
      .element(page.getByRole("status").filter({ hasText: ESSAY_COPY.copied }))
      .toBeVisible();

    const [call] = write.mock.calls;
    requireTestCondition(call !== undefined, "Copy wrote nothing");
    const [items] = call;
    const [item] = items;
    requireTestCondition(item !== undefined, "Copy wrote no clipboard item");
    const html = await (await item.getType("text/html")).text();
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const root = parsed.body.firstElementChild;
    requireTestCondition(root instanceof HTMLElement, "No pasted root");
    document.body.append(root);
    try {
      const pasted = page.elementLocator(root);

      await expect
        .element(pasted.getByText("River towns", { exact: true }))
        .toHaveStyle({ textAlign: "center" });
      await expect
        .element(pasted.getByText("Floods", { exact: true }))
        .toHaveStyle({ fontStyle: "italic" });
      await expect
        .element(
          pasted.getByText("The river rose each spring.", { exact: true }),
        )
        .toHaveStyle({ fontSize: "16px" });
      await expect
        .element(pasted.getByText(ESSAY_COPY.worksCited, { exact: true }))
        .toHaveStyle({ textAlign: "center" });
      await expect
        .element(pasted.getByText("Delta Voices", { exact: true }))
        .toHaveStyle({ fontStyle: "italic" });
      await expect
        .element(
          pasted.getByText("Lee, Ana. Delta Voices, 2004.", { exact: true }),
        )
        .toBeVisible();
    } finally {
      root.remove();
      write.mockRestore();
    }
  });
});
