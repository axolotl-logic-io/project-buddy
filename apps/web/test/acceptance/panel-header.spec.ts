import { expect, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import { questPanel } from "../support/parts/quest-panel/playwright.ts";
import { toggleColors } from "../support/parts/side-panel/header.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { click } from "../support/stable/playwright.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";

async function openQuestOverview(
  page: Page,
  account: User,
  testData: TestData,
): Promise<void> {
  const quest = await testData.quest("Fox quest");
  await logIn(page, account, `/quests/${quest.id}`);
  await questPanel.open(page, { docked: true });
}

test.describe("use_case_use_on_phone", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("hovering over the header looks like hovering over the toggle", {
    tag: ["@visual-pointer", "@webkit"],
  }, async ({ account, page, testData }) => {
    await openQuestOverview(page, account, testData);

    const toggle = questPanel.closeButton(page);
    const header = questPanel.header(page);
    const resting = await toggle.evaluate(toggleColors);

    await toggle.hover();
    const hovered = await toggle.evaluate(toggleColors);
    expect(hovered).not.toStrictEqual(resting);
    const cursor = await toggle.evaluate(
      (element) => getComputedStyle(element).cursor,
    );

    await header.hover();

    await expect(header).toHaveCSS("cursor", cursor);
    expect(await toggle.evaluate(toggleColors)).toStrictEqual(hovered);
  });

  test("leaving the header clears the hover state", {
    tag: ["@visual-pointer", "@webkit"],
  }, async ({ account, page, testData }) => {
    await openQuestOverview(page, account, testData);

    const toggle = questPanel.closeButton(page);
    const resting = await toggle.evaluate(toggleColors);
    await questPanel.header(page).hover();
    expect(await toggle.evaluate(toggleColors)).not.toStrictEqual(resting);

    await page.getByRole("main").hover();

    expect(await toggle.evaluate(toggleColors)).toStrictEqual(resting);
  });

  test("clicking the header works the toggle", {
    tag: ["@visual-pointer", "@webkit"],
  }, async ({ account, page, testData }) => {
    await openQuestOverview(page, account, testData);

    await click(questPanel.header(page));

    await expect(questPanel.closeButton(page)).toBeHidden();
    await expect(questPanel.trigger(page)).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await expect(questPanel.trigger(page)).toBeFocused();
  });
});
