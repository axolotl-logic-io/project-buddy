// A page shows its server's HTML before its scripts arrive. Hold the
// scripts to check what the user can read or do in that window.

import { expect } from "@playwright/test";
import { newPerformanceId } from "@/ids.ts";
import { readLists } from "@/lists/list-store.ts";
import { startPerformance } from "@/performances/performance-store.ts";
import { saveRite } from "@/rites/rite-store.ts";
import { NEW_QUEST_COPY } from "@/ui/copy/quests.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { test } from "../support/playwright/request-fixtures.ts";
import { named } from "../support/stable/named.ts";
import {
  click,
  open as openPage,
  whenHydrated,
} from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";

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

test.describe("use_case_perform_rite", () => {
  test("the transcript shows formatted text before its scripts arrive", {
    tag: "@product-outcome",
  }, async ({ account, holdRequests, page, testData }) => {
    const quest = await testData.quest("Garden");
    const [list] = await readLists(account.id, quest.id);
    const rite = await saveRite(account.id, {
      name: "Garden rite",
      firstMessage: "# Plan the garden",
      replies: ["Noted."],
      order: "random",
      loop: true,
      finalReply: "",
    });
    requireTestCondition(list !== undefined, "The quest has a Tasks list");
    requireTestCondition(rite !== undefined, "The rite was saved");
    const performance = await startPerformance(account.id, quest.id, {
      id: newPerformanceId(),
      listId: list.id,
      riteId: rite.id,
    });
    requireTestCondition(performance !== undefined, "The performance started");
    await logIn(page, account);

    const scripts = await holdRequests(SCRIPT_CHUNK);
    await openPage(page, `/quests/${quest.id}`, {
      waitUntil: "commit",
      state: "server",
    });
    const firstMessage = page.getByRole(
      ...named("heading", "Plan the garden", { level: 3 }),
    );
    await expect(firstMessage).toBeVisible();

    scripts.release();
    await whenHydrated(page);
    await expect(firstMessage).toBeVisible();
  });
});
