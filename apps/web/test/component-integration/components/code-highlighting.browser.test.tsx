import { afterEach, describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { Markdown } from "@/components/markdown.tsx";
import {
  codeColors,
  isHighlighted,
} from "../../support/parts/highlighting/browser.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";

// Resolves when the code block in container shows its highlighting, on the
// DOM change that brings it. It has no clock: the test's own deadline fails
// it if the highlighting never comes.
function highlighting(container: HTMLElement): Promise<void> {
  const highlighted = Promise.withResolvers<void>();
  const observer = new MutationObserver(settle);
  function settle(): void {
    if (isHighlighted(container)) {
      observer.disconnect();
      highlighted.resolve();
    }
  }
  observer.observe(container, { childList: true, subtree: true });
  settle();
  return highlighted.promise;
}

describe("code highlighting", () => {
  afterEach(cleanup);

  test("the first code block becomes highlighted without preloading the engine", {
    tags: ["visual-pointer"],
  }, async () => {
    applyTheme("parchment");
    const { container } = await render(
      <Markdown
        text={["```python", "print(1)", "```"].join("\n")}
        running={false}
      />,
    );

    await expect.element(page.getByText("print(1)")).toBeVisible();

    await highlighting(container);

    expect(codeColors(document)).toBeGreaterThan(1);
  });
});
