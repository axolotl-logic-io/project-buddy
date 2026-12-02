// A page shows its server's HTML before its scripts arrive. A control that
// works only through its handlers must refuse input until they do, so the
// user never loses a click. Each test holds the scripts until it has
// checked the page in between.

import { expect } from "@playwright/test";
import { NEW_QUEST_COPY } from "@/ui/copy/quests.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import { click, open as openPage } from "../support/stable/playwright.ts";

// The site's scripts, but not its stylesheets, which hold the page's own
// inline scripts back.
const SCRIPT_CHUNK = /\/_next\/static\/chunks\/[^?]+\.js(?:\?|$)/u;

test.describe("use_case_new_quest", () => {
  test("New quest refuses a click until the page can open its dialog, then opens it", {
    tag: ["@feedback-recovery", "@webkit"],
  }, async ({ account, page }) => {
    await logIn(page, account);
    const scripts = Promise.withResolvers<void>();
    // Routing turns off the browser's cache, so the page asks for every
    // script again.
    await page.route(SCRIPT_CHUNK, async (route) => {
      await scripts.promise;
      await route.fallback();
    });
    try {
      // The held scripts hold the load event too.
      await openPage(page, "/quests", { waitUntil: "commit", state: "server" });
      const open = page.getByRole(...named("button", NEW_QUEST_COPY.open));
      await expect(open).toBeDisabled();

      const opened = click(open, { state: "server" });
      scripts.resolve();
      await opened;
      await expect(
        page.getByRole(...named("dialog", NEW_QUEST_COPY.title)),
      ).toBeVisible();
    } finally {
      scripts.resolve();
      await page.unrouteAll({ behavior: "wait" });
    }
  });
});
