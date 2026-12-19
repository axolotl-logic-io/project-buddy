import { describe, expect, test } from "vitest";
import { checkLintFixture } from "./lint-fixtures.ts";

const DOM_ASSERTION = "Assert on the DOM element";
const CONTEXT_READ = "Use React's use(Context)";
const CONTEXT_PROVIDER = "Render the context directly";

describe("react and dom", () => {
  test("browser assertions find optional DOM reads and simple aliases", async ({
    signal,
  }) => {
    await expect(
      checkLintFixture(
        {
          rules: ["browser-dom-assertions"],
          samples: {
            "test/example/sample.tsx": [
              ['import { page } from "vitest/browser";'],
              [
                'expect(svg?.getAttribute("aria-hidden")).toBe("true");',
                DOM_ASSERTION,
              ],
              ['expect(p?.textContent).toBe("A");', DOM_ASSERTION],
              [
                'function check() { const attribute = svg?.getAttribute("role"); expect(attribute).toBe("img"); }',
                DOM_ASSERTION,
              ],
              [
                'function check() { const text = paragraph.textContent; expect(text).not.toContain("hidden"); }',
                DOM_ASSERTION,
              ],
              [
                "const focused = document.activeElement; expect(button).toBe(focused);",
                DOM_ASSERTION,
              ],
              ['expect(paragraph).toHaveProperty("textContent", "A B");'],
              ['expect(svg).toHaveAttribute("role", "img");'],
              ["expect(button).toHaveFocus();"],
              [
                'function text() { const value = paragraph.textContent; return value; } function check() { const value = "plain"; expect(value).toBe("plain"); }',
              ],
            ],
            "test/example/value.test.ts": [
              ['import { expect } from "vitest";'],
              ['expect(paragraph.textContent).toBe("A");'],
            ],
          },
        },
        signal,
      ),
    ).resolves.toStrictEqual([]);
  });

  test("checks context consumers and providers for React 19 APIs", async ({
    signal,
  }) => {
    await expect(
      checkLintFixture(
        {
          rules: ["react-context-aliases"],
          samples: {
            "src/sample.tsx": [
              ['import { useContext as useTheme } from "react";', CONTEXT_READ],
              ['const P = Context["Provider"];', CONTEXT_PROVIDER],
              ["const Provider = ThemeContext.Provider;", CONTEXT_PROVIDER],
              ['import { useContext as useTheme } from "./ui.ts";'],
              ['import { use } from "react";'],
              ["const theme = use(ThemeContext);"],
              ["const supplied = <ThemeContext value={theme} />;"],
            ],
          },
        },
        signal,
      ),
    ).resolves.toStrictEqual([]);
  });
});
