// A page that fails while rendering reaches the browser as a bare document
// without the server-rendered appearance, and React renders <html> with the
// default theme attributes. PageError applies the saved theme
// itself, so the error page looks like every other page.

import { pageErrorFixture, pageError2Fixture } from "../../../../stories/fixtures/components/ui/page-error.fixture.tsx";
import { afterEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PROBLEMS_COPY } from "@/shared/presentation/copy/problems.ts";
import { THEME_ATTRIBUTE } from "@/shared/presentation/themes/theme-choice.ts";
import { DEFAULT_THEME } from "@/shared/presentation/themes/themes.ts";
import { applyTheme } from "../../themes/theme-test-kit.ts";

// The browser's cookies when Espresso Leather is saved, beside a stale cookie from the
// removed Extras switches, which must hide nothing.
const SAVED_COOKIES = "theme=espresso-leather; hidden-extras=page-decorations";



function noRetry(): void {
  // The tests never retry.
}

function renderErrorPage(cookies: string): ReturnType<typeof render> {
  vi.spyOn(Document.prototype, "cookie", "get").mockReturnValue(cookies);
  applyTheme();
  return render(pageErrorFixture({ noRetry }));
}

describe("page error", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("under a trail band, which names the page, its heading is a section's", {
    tags: ["discoverability"],
  }, async () => {
    await render(
      pageError2Fixture({ noRetry }),
    );

    await expect
      .element(page.getByRole("heading", { level: 2 }))
      .toHaveTextContent(PROBLEMS_COPY.errorHeading);
    expect(
      page
        .getByRole("heading", { level: 1 })
        .elements()
        .map((heading) => heading.textContent),
      "the page's one heading is the band's",
    ).toStrictEqual(["Settings"]);
  });

  describe("use_case_choose_theme", () => {
    test("an error page keeps the saved theme and hides nothing", async () => {
      await renderErrorPage(SAVED_COOKIES);

      const root = document.documentElement;

      expect(root).toHaveAttribute(THEME_ATTRIBUTE, "espresso-leather");
      expect(root).not.toHaveAttribute("data-hide");
    });

    test("an error page keeps the defaults when nothing is saved", {
      tags: ["feedback-recovery"],
    }, async () => {
      await renderErrorPage("");

      const root = document.documentElement;

      expect(root).toHaveAttribute(THEME_ATTRIBUTE, DEFAULT_THEME);
    });
  });
});
