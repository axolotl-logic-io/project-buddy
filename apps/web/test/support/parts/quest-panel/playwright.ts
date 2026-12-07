import { expect, type Locator, type Page, test } from "@playwright/test";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { QUEST_SIDEBAR_COPY } from "@/ui/copy/quest-sidebar.ts";
import { named } from "../../stable/named.ts";
import { click, settled } from "../../stable/playwright.ts";
import { panelHeader } from "../side-panel/playwright.ts";

const { expand, collapse }: typeof QUEST_OVERVIEW_COPY.panel =
  QUEST_OVERVIEW_COPY.panel;

function trigger(scope: Page | Locator): Locator {
  return scope.getByRole(...named("button", expand));
}

function closeButton(page: Page): Locator {
  return page.getByRole(...named("button", collapse));
}

function header(page: Page): Locator {
  return panelHeader(
    page.getByRole(...named("dialog", QUEST_OVERVIEW_COPY.panel.label)),
  );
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

// Opens one of the panel's folder tabs, such as Timer.
async function show(
  page: Page,
  tab: keyof typeof QUEST_SIDEBAR_COPY.tabNames,
): Promise<void> {
  await test.step(`questPanel.show ${tab}`, async () => {
    const folder = page.getByRole(
      ...named("tab", QUEST_SIDEBAR_COPY.tabNames[tab]),
    );
    await click(folder);
    await expect(folder).toHaveAttribute("aria-selected", "true");
  });
}

const questPanel: {
  readonly close: typeof close;
  readonly closeButton: typeof closeButton;
  readonly header: typeof header;
  readonly open: typeof open;
  readonly show: typeof show;
  readonly trigger: typeof trigger;
} = { close, closeButton, header, open, show, trigger };

export { questPanel };
