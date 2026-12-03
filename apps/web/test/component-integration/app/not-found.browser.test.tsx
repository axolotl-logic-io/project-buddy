// Each page that isn't found says what can't be found: any page, or a
// quest. A page whose notFound() runs while rendering reaches the browser without the server-rendered appearance,
// and React renders <html> with the default theme attributes. The
// not-found page applies the saved mode itself, so it looks like every
// other page.

import { afterEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { QuestNotFound } from "@/app/(stream)/(site)/(workspace)/quests/[questId]/(overview)/quest-not-found.tsx";
import NotFound from "@/app/(stream)/(site)/not-found.tsx";
import { userMessage } from "@/errors/app-error.ts";
import {
  DEFAULT_THEME_ATTRIBUTES,
  MODE_ATTRIBUTE,
  THEME_ATTRIBUTE,
} from "@/themes/theme-choice.ts";
import { PROBLEMS_COPY } from "@/ui/copy/problems.ts";
import { named } from "../../support/stable/named.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";

// The browser's cookies when Dark is saved, beside a stale cookie from the
// removed Extras switches, which must hide nothing.
const SAVED_COOKIES = "theme=parchment.dark; hidden-extras=page-decorations";

describe("not found", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("use_case_open_missing_page", () => {
    test("an address the site doesn't have says the page can't be found", {
      tags: ["feedback-recovery"],
    }, async () => {
      await render(<NotFound />);

      await expect
        .element(page.getByText(PROBLEMS_COPY.pageNotFound))
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("link", PROBLEMS_COPY.questsLink)))
        .toHaveAttribute("href", "/quests");
    });

    test("a missing quest says the quest can't be found", {
      tags: ["feedback-recovery"],
    }, async () => {
      await render(<QuestNotFound />);

      await expect
        .element(page.getByText(userMessage("not-found")))
        .toBeVisible();
    });
  });

  describe("use_case_choose_theme", () => {
    test("a page that isn't found keeps the saved mode and hides nothing", {
      tags: ["visual-pointer"],
    }, async () => {
      vi.spyOn(Document.prototype, "cookie", "get").mockReturnValue(
        SAVED_COOKIES,
      );
      applyTheme(DEFAULT_THEME_ATTRIBUTES[THEME_ATTRIBUTE]);
      await render(<NotFound />);

      const root = document.documentElement;

      expect(root).toHaveAttribute(MODE_ATTRIBUTE, "dark");
      expect(root).not.toHaveAttribute("data-hide");
    });
  });
});
