// A page shows its server's HTML before its scripts arrive. A control that
// works only through its handlers must refuse input until they do, so the
// user never loses a click. Each test holds the scripts until it has
// checked the page in between.

import { expect } from "@playwright/test";
import { NEW_QUEST_COPY } from "@/ui/copy/quests.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { test } from "../support/playwright/request-fixtures.ts";
import { named } from "../support/stable/named.ts";
import { click, open as openPage } from "../support/stable/playwright.ts";

// The site's scripts, but not its stylesheets, which hold the page's own
// inline scripts back.
const SCRIPT_CHUNK = /\/_next\/static\/chunks\/[^?]+\.js(?:\?|$)/u;

test.describe("use_case_new_quest", () => {
  test("the New quest button stays disabled until the page can open its dialog", {
    tag: ["@feedback-recovery", "@webkit"],
  }, async ({ account, holdRequests, page }) => {
    await logIn(page, account);
    // Routing turns off the browser's cache, so the page asks for every
    // script again. The held scripts hold the load event too.
    const scripts = await holdRequests(SCRIPT_CHUNK);
    await openPage(page, "/quests", { waitUntil: "commit", state: "server" });
    const open = page.getByRole(...named("button", NEW_QUEST_COPY.open));
    await expect(open).toBeDisabled();

    const opened = click(open, { state: "server" });
    scripts.release();
    await opened;
    await expect(
      page.getByRole(...named("dialog", NEW_QUEST_COPY.title)),
    ).toBeVisible();
  });
});
