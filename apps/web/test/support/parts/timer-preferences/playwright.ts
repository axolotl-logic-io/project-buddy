import { expect, type Locator, type Page, test } from "@playwright/test";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { click } from "../../stable/playwright.ts";

function trigger(page: Page): Locator {
  return page.getByRole("button", {
    name: TIMER_COPY.preferences,
    exact: true,
  });
}

function backToControls(panel: Locator): Locator {
  return panel.getByRole("link", { name: TIMER_COPY.backToControls });
}

async function open(page: Page): Promise<Locator> {
  return await test.step("timerPreferences.open", async () => {
    await click(trigger(page));
    const panel = page.getByRole("dialog", {
      name: TIMER_COPY.preferences,
      exact: true,
    });
    await expect(panel).toBeVisible();
    return panel;
  });
}

const timerPreferences: {
  readonly backToControls: typeof backToControls;
  readonly open: typeof open;
  readonly trigger: typeof trigger;
} = { backToControls, open, trigger };

export { timerPreferences };
