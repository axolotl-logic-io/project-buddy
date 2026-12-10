// Starting a performance on a quest's Overview in the built site, where the
// server's page with the performance takes the place of the one without it.

import { expect, type Locator } from "@playwright/test";
import { PERFORMANCE_COPY } from "@/ui/copy/performances.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import { boxOf, check, click } from "../support/stable/playwright.ts";
import { holdServerAction } from "./hold-page-response.ts";

const RITE = "Garden rite";
const RITE_CHOICE = new RegExp(`^${RITE}`, "u");
// A list section's name: its list's name, then its size.
const TASKS_SECTION = /^Tasks/u;

const VIEWPORTS = {
  desktop: { width: 1280, height: 720 },
  phone: { width: 412, height: 839 },
} as const;

// Where a box ends, below the page's top.
async function endOf(box: Locator): Promise<number> {
  const bounds = await boxOf(box);
  return bounds.y + bounds.height;
}

async function topOf(box: Locator): Promise<number> {
  const bounds = await boxOf(box);
  return bounds.y;
}

test.describe("use_case_perform_rite", () => {
  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    test(`on Overview on a ${name}, the performance comes after the list sections, with its composer in view and focus on its name`, {
      tag: "@keyboard-focus",
    }, async ({ page, account, testData }) => {
      await page.setViewportSize(viewport);
      const quest = await testData.quest("Garden");
      await testData.task(quest, "Order seeds");
      await testData.rite(RITE);
      await logIn(page, account, `/quests/${quest.id}`);
      const candle = page.getByRole(
        ...named("button", QUEST_OVERVIEW_COPY.performRiteOn("Tasks")),
      );
      await click(candle);
      const dialog = page.getByRole(
        ...named("dialog", QUEST_OVERVIEW_COPY.performRite),
      );
      await check(dialog.getByRole(...named("radio", RITE_CHOICE)));

      const performance = page.getByRole(...named("region", RITE));
      await holdServerAction(page, async ({ requested, answer }) => {
        await click(
          dialog.getByRole(...named("button", PERFORMANCE_COPY.start)),
          { state: "pending" },
        );
        await requested;
        await expect(dialog).toHaveCount(0);
        await expect(candle).toHaveAttribute("aria-busy", "true");
        await expect(performance).toHaveCount(0);
        answer("continue");
      });

      await expect(
        performance.getByRole(...named("heading", RITE)),
      ).toBeFocused();
      await expect(
        page.getByRole(...named("textbox", PERFORMANCE_COPY.message)),
      ).toBeInViewport();
      const sections = page.getByRole(...named("region", TASKS_SECTION));
      expect(await endOf(sections)).toBeLessThanOrEqual(
        await topOf(performance),
      );
      await expect(
        page.getByRole(
          ...named("button", QUEST_OVERVIEW_COPY.performRiteOn("Tasks")),
        ),
      ).toHaveCount(0);
    });
  }
});
