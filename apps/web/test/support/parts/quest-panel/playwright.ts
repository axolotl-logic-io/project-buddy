import { expect, type Locator, type Page, test } from "@playwright/test";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { named } from "../../stable/named.ts";
import { click, settled } from "../../stable/playwright.ts";

const { expand, collapse }: typeof QUEST_OVERVIEW_COPY.panel =
  QUEST_OVERVIEW_COPY.panel;

function trigger(scope: Page | Locator): Locator {
  return scope.getByRole(...named("button", expand));
}

function closeButton(page: Page): Locator {
  return page.getByRole(...named("button", collapse));
}

async function open(page: Page, { docked = false } = {}): Promise<void> {
  // The wide layout opens the dock after hydration.
  if (docked) {
    await test.step("questPanel.waitForDock", async () => {
      await settled(page);
      await expect(closeButton(page)).toBeVisible();
    });

    return;
  }

  await test.step("questPanel.open", async () => {
    await click(trigger(page));
    await expect(closeButton(page)).toBeVisible();
  });
}

async function close(page: Page): Promise<void> {
  await test.step("questPanel.close", async () => {
    const button = closeButton(page);
    await click(button);
    await expect(button).toBeHidden();
  });
}

const questPanel: {
  readonly close: typeof close;
  readonly open: typeof open;
  readonly trigger: typeof trigger;
} = { close, open, trigger };

export { questPanel };
