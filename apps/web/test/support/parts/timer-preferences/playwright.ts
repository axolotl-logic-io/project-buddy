import { expect, type Locator, type Page, test } from "@playwright/test";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { named } from "../../stable/named.ts";
import { click } from "../../stable/playwright.ts";

function trigger(page: Page): Locator {
  return page.getByRole(...named("button", TIMER_COPY.preferences));
}

function startNewTimer(panel: Locator): Locator {
  return panel.getByRole(...named("link", TIMER_COPY.startNewTimer));
}

async function open(page: Page): Promise<Locator> {
  return await test.step("timerPreferences.open", async () => {
    await click(trigger(page));
    const panel = page.getByRole(...named("dialog", TIMER_COPY.preferences));
    await expect(panel).toBeVisible();
    return panel;
  });
}

const timerPreferences: {
  readonly startNewTimer: typeof startNewTimer;
  readonly open: typeof open;
  readonly trigger: typeof trigger;
} = { startNewTimer, open, trigger };

export { timerPreferences };
