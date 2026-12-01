// Issue #1320's scenarios, one test each, through the built site: Quick
// Add's saved status shows beside its Add button and moves nothing. In
// each, the user's Active quest "Life" has its task list "Tasks", and the
// user has opened Quick Add on Life's page, where Life and Tasks are chosen.
import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import type { QuestId } from "@/ids.ts";
import { readLife } from "@/quests/quest-index-store.ts";
import { ensureLife } from "@/quests/store.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";
import { quickAdd } from "../support/parts/quick-add/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { boxOf, click, select } from "../support/stable/playwright.ts";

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
  return quickAdd.open(page);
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

    await quickAdd.add(dialog, "Buy milk");

    const status = dialog.getByRole("status");
    await expect(status).toHaveText(
      QUICK_ADD_COPY.savedToList("Life", "Tasks"),
    );
    await expectBeside(status, quickAdd.submitButton(dialog));
  });

  test("The status doesn't move the dialog", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const dialog = await openQuickAdd(page, account, await lifeOf(account));
    const before = await boxOf(dialog);
    const addBefore = await boxOf(quickAdd.submitButton(dialog));

    await quickAdd.add(dialog, "Buy milk");

    await expect(dialog.getByRole("status")).toHaveText(
      QUICK_ADD_COPY.savedToList("Life", "Tasks"),
    );
    await expect(quickAdd.submitButton(dialog)).toBeEnabled();
    expect((await boxOf(dialog)).height).toBe(before.height);
    expect(await boxOf(quickAdd.submitButton(dialog))).toEqual(addBefore);
  });

  test("Add date returns to the text with the status beside Add", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const lifeId = await lifeOf(account);
    const dialog = await openQuickAdd(page, account, lifeId);
    await select(quickAdd.list(dialog), { label: "Dates" });

    await quickAdd.add(dialog, "Dentist");
    await expect(
      dialog.getByRole("group", { name: DATES_COPY.quickAdd.step }),
    ).toBeVisible();
    await click(
      dialog.getByRole("button", { name: DATES_COPY.dialog.add, exact: true }),
    );

    const status = dialog.getByRole("status");
    await expect(status).toHaveText(
      QUICK_ADD_COPY.savedToList("Life", "Dates"),
    );
    await expectBeside(status, quickAdd.submitButton(dialog));
  });

  test("A screen reader hears the status", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const dialog = await openQuickAdd(page, account, await lifeOf(account));
    const status = dialog.getByRole("status");
    await expect(status).toBeAttached();
    await expect(status).toHaveText("");

    await quickAdd.add(dialog, "Buy milk");

    await expect(status).toHaveText(
      QUICK_ADD_COPY.savedToList("Life", "Tasks"),
    );
  });
});
