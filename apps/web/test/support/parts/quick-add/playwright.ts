import { expect, type Locator, type Page, test } from "@playwright/test";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";
import { click, fill, select } from "../../stable/playwright.ts";
import { sitePanel } from "../site-panel/playwright.ts";

function trigger(panel: Locator): Locator {
  return panel.getByRole("button", {
    name: QUICK_ADD_COPY.panelItem,
    exact: true,
  });
}

function dialog(page: Page): Locator {
  return page.getByRole("dialog", {
    name: QUICK_ADD_COPY.heading,
    exact: true,
  });
}

function text(panel: Locator): Locator {
  return panel.getByRole("textbox", { name: QUICK_ADD_COPY.textLabel });
}

function submitButton(panel: Locator): Locator {
  return panel.getByRole("button", { name: QUICK_ADD_COPY.save, exact: true });
}

function list(panel: Locator): Locator {
  return panel.getByRole("combobox", { name: QUICK_ADD_COPY.listLabel });
}

function quest(panel: Locator): Locator {
  return panel.getByRole("combobox", { name: QUICK_ADD_COPY.questLabel });
}

async function open(page: Page, fromPanel?: Locator): Promise<Locator> {
  return await test.step("quickAdd.open", async () => {
    const panel = fromPanel ?? (await sitePanel.open(page));
    await click(trigger(panel));
    const form = dialog(page);
    await expect(form).toBeVisible();
    return form;
  });
}

async function prepare(
  panel: Locator,
  value: string,
  listName?: string,
): Promise<void> {
  await test.step("quickAdd.prepare", async () => {
    if (listName !== undefined) {
      await select(list(panel), { label: listName });
    }
    await fill(text(panel), value);
  });
}

async function add(
  panel: Locator,
  value: string,
  listName?: string,
): Promise<void> {
  await test.step("quickAdd.add", async () => {
    await prepare(panel, value, listName);
    await click(submitButton(panel));
  });
}

async function close(panel: Locator): Promise<void> {
  await test.step("quickAdd.close", async () => {
    await click(panel.getByRole("button", { name: QUICK_ADD_COPY.close }));
    await expect(panel).toBeHidden();
  });
}

const quickAdd: {
  readonly add: typeof add;
  readonly close: typeof close;
  readonly list: typeof list;
  readonly open: typeof open;
  readonly prepare: typeof prepare;
  readonly quest: typeof quest;
  readonly submitButton: typeof submitButton;
  readonly text: typeof text;
} = { add, close, list, open, prepare, quest, submitButton, text };

export { quickAdd };
