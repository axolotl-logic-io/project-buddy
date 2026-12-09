// The page header across client navigation in the built site, where the
// App Router keeps a page the user left mounted but hidden.

import { expect, type Locator, type Page } from "@playwright/test";
import {
  NEW_QUEST_COPY,
  QUEST_COPY,
  QUEST_FINDER_COPY,
  QUESTS_COPY,
} from "@/ui/copy/quests.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { questPanel } from "../support/parts/quest-panel/playwright.ts";
import { timerPreferences } from "../support/parts/timer-preferences/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import {
  boxOf,
  click,
  open,
  revisit,
  whenHydrated,
} from "../support/stable/playwright.ts";

// Wide enough that a quest's panel docks beside the page.
const WIDE_SCREEN = { width: 1280, height: 720 };

function newQuest(page: Page): Locator {
  return page.getByRole(...named("button", NEW_QUEST_COPY.open));
}

// How far New quest sits from the trail band's right edge, in CSS pixels.
async function roomAfterNewQuest(page: Page): Promise<number> {
  const band = await boxOf(
    page.getByRole(...named("region", SITE_COPY.breadcrumbs)),
  );
  const button = await boxOf(newQuest(page));
  return band.x + band.width - (button.x + button.width);
}

// Opens Quests from the trail band or the site panel's link.
async function openQuests(page: Page): Promise<void> {
  await click(page.getByRole(...named("link", QUESTS_COPY.headerLink)));
  await whenHydrated(newQuest(page));
}

// Opens the quest from Quests and waits for its page to be interactive.
async function openQuest(page: Page, name: string): Promise<void> {
  await click(page.getByRole(...named("button", QUEST_FINDER_COPY.allQuests)));
  await click(page.getByRole(...named("link", name)));
  await whenHydrated(page.getByRole(...named("button", QUEST_COPY.rename)));
}

test.describe("use_case_new_quest", () => {
  test("the New quest button stays at the right of Quests' trail band after leaving a quest with its panel docked", {
    tag: "@visual-pointer",
  }, async ({ account, page, testData }) => {
    await page.setViewportSize(WIDE_SCREEN);
    await testData.quest("Garden");
    await logIn(page, account);
    await openQuests(page);
    const room = await roomAfterNewQuest(page);
    await openQuest(page, "Garden");

    await openQuests(page);

    expect(await roomAfterNewQuest(page)).toBe(room);
  });

  test("leaving a quest with its panel closed takes its tab out of the header, and Back brings it back", {
    tag: "@navigation-context",
  }, async ({ account, page, testData }) => {
    await page.setViewportSize(WIDE_SCREEN);
    await testData.quest("Garden");
    await logIn(page, account);
    await openQuests(page);
    const room = await roomAfterNewQuest(page);
    await openQuest(page, "Garden");
    await questPanel.close(page);
    await expect(questPanel.trigger(page.getByRole("banner"))).toBeVisible();

    await openQuests(page);
    expect(await roomAfterNewQuest(page)).toBe(room);
    await expect(questPanel.trigger(page.getByRole("banner"))).toHaveCount(0);

    await revisit(page, "back");
    await expect(questPanel.trigger(page.getByRole("banner"))).toBeVisible();
  });
});

test.describe("use_case_timer_start", () => {
  test("setup has no Timer preferences, and the timer that Start opens has them", async ({
    page,
  }) => {
    await open(page, "/timer");
    const start = page.getByRole(...named("button", TIMER_COPY.start));
    await whenHydrated(start);
    await expect(timerPreferences.trigger(page)).toHaveCount(0);

    await click(start);
    await expect(timerPreferences.trigger(page)).toBeVisible();
  });
});
