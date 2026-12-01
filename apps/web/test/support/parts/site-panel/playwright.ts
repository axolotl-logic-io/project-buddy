import { expect, type Locator, type Page, test } from "@playwright/test";
import { SITE_PANEL_COPY } from "@/ui/copy/site.ts";
import { click } from "../../stable/playwright.ts";

function trigger(scope: Page | Locator): Locator {
  return scope.getByRole("button", {
    name: SITE_PANEL_COPY.title,
    exact: true,
  });
}

function dialog(page: Page): Locator {
  return page.getByRole("dialog", { name: SITE_PANEL_COPY.title, exact: true });
}

function closeButton(page: Page): Locator {
  return dialog(page).getByRole("button", {
    name: SITE_PANEL_COPY.close,
    exact: true,
  });
}

async function open(page: Page): Promise<Locator> {
  return await test.step("sitePanel.open", async () => {
    await click(trigger(page));
    const panel = dialog(page);
    await expect(panel).toBeVisible();
    return panel;
  });
}

const sitePanel: {
  readonly closeButton: typeof closeButton;
  readonly dialog: typeof dialog;
  readonly open: typeof open;
  readonly trigger: typeof trigger;
} = { closeButton, dialog, open, trigger };

export { sitePanel };
