// Issue #1320's scenarios, one test each, through the built site: Quick
// Add's saved status shows beside its Add button and moves nothing. In
// each, the user's Active quest "Life" has its task list "Tasks", and the
// user has opened Quick Add on Life's page, where Life and Tasks are chosen.
import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import type { QuestId } from "@/ids.ts";
import { saveList } from "@/lists/list-store.ts";
import { readLife } from "@/quests/quest-index-store.ts";
import { ensureLife } from "@/quests/store.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";
import { SITE_PANEL_COPY } from "@/ui/copy/site.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { waitForHydrated } from "../system/page-helpers.ts";

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

async function lifeOf(user: User): Promise<QuestId> {
  await ensureLife(user.id);
  const life = (await readLife(user.id))?.quest;
  if (life === undefined) {
    throw new Error("The account has no Life");
  }
  return life.id;
}

// Opens Quick Add on the quest's page and returns its dialog.
async function openQuickAdd(
  page: Page,
  user: User,
  questId: QuestId,
): Promise<Locator> {
  await logIn(page, user, `/quests/${questId}`);
  const panel = page.getByRole("button", { name: SITE_PANEL_COPY.title });
  await waitForHydrated(panel);
  await panel.click();
  await page
    .getByRole("button", { name: QUICK_ADD_COPY.panelItem, exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: QUICK_ADD_COPY.heading });
  await expect(dialog).toBeVisible();
  // Measures the dialog once it has popped in.
  await dialog.evaluate(async (node) => {
    await Promise.allSettled(
      node.getAnimations({ subtree: true }).map(({ finished }) => finished),
    );
  });
  return dialog;
}

function addButton(dialog: Locator): Locator {
  return dialog.getByRole("button", { name: QUICK_ADD_COPY.save, exact: true });
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("The element isn't shown");
  }
  return box;
}

async function add(dialog: Locator, text: string): Promise<void> {
  await dialog
    .getByRole("textbox", { name: QUICK_ADD_COPY.textLabel })
    .fill(text);
  await addButton(dialog).click();
}

// The status is on the button's line, to its right.
async function expectBeside(status: Locator, button: Locator): Promise<void> {
  const words = await boxOf(status);
  const beside = await boxOf(button);
  expect(words.x).toBeGreaterThanOrEqual(beside.x + beside.width);
  const middle = words.y + words.height / 2;
  expect(middle).toBeGreaterThan(beside.y);
  expect(middle).toBeLessThan(beside.y + beside.height);
}

test.describe("use_case_quick_add", () => {
  test("The status shows beside Add", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const dialog = await openQuickAdd(page, account, await lifeOf(account));

    await add(dialog, "Buy milk");

    const status = dialog.getByRole("status");
    await expect(status).toHaveText(
      QUICK_ADD_COPY.savedToList("Life", "Tasks"),
    );
    await expectBeside(status, addButton(dialog));
  });

  test("The status doesn't move the dialog", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const dialog = await openQuickAdd(page, account, await lifeOf(account));
    const before = await boxOf(dialog);
    const addBefore = await boxOf(addButton(dialog));

    await add(dialog, "Buy milk");

    await expect(dialog.getByRole("status")).toHaveText(
      QUICK_ADD_COPY.savedToList("Life", "Tasks"),
    );
    await expect(addButton(dialog)).toBeEnabled();
    expect((await boxOf(dialog)).height).toBe(before.height);
    expect(await boxOf(addButton(dialog))).toEqual(addBefore);
  });

  test("Add date returns to the text with the status beside Add", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const lifeId = await lifeOf(account);
    await saveList(account.id, lifeId, { name: "Dates", type: "date" });
    const dialog = await openQuickAdd(page, account, lifeId);
    await dialog
      .getByRole("combobox", { name: QUICK_ADD_COPY.listLabel })
      .selectOption({ label: "Dates" });

    await add(dialog, "Dentist");
    await expect(
      dialog.getByRole("group", { name: DATES_COPY.quickAdd.step }),
    ).toBeVisible();
    await dialog
      .getByRole("button", { name: DATES_COPY.dialog.add, exact: true })
      .click();

    const status = dialog.getByRole("status");
    await expect(status).toHaveText(
      QUICK_ADD_COPY.savedToList("Life", "Dates"),
    );
    await expectBeside(status, addButton(dialog));
  });

  test("A screen reader hears the status", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const dialog = await openQuickAdd(page, account, await lifeOf(account));
    const status = dialog.getByRole("status");
    await expect(status).toBeAttached();
    await expect(status).toHaveText("");

    await add(dialog, "Buy milk");

    await expect(status).toHaveText(
      QUICK_ADD_COPY.savedToList("Life", "Tasks"),
    );
  });
});
