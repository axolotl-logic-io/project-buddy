import { expect, type Locator, type Page } from "@playwright/test";
import { TIMER_PATH } from "@/timer/schedule.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { waitForHydrated } from "../system/page-helpers.ts";

const SHARED_WORK_MINUTES = 50;
const SHARED_TIMER = `/timer/${SHARED_WORK_MINUTES}/10/0`;
const UNKNOWN_TIMER = "/timer/50/0/0";
const PHONE_WIDTH = 320;
const PHONE_HEIGHT = 568;
const TARGET_SIZE = 44;
const MS_PER_MINUTE = 60_000;
const SHARED_BREAK_START_MS: number = SHARED_WORK_MINUTES * MS_PER_MINUTE;
const NEW_TIMER = /\/timer\/25\/10\/\d+$/u;

function preferencesButton(page: Page): Locator {
  return page.getByRole("button", {
    name: TIMER_COPY.preferences,
    exact: true,
  });
}

function preferences(page: Page): Locator {
  return page.getByRole("dialog", { name: TIMER_COPY.preferences });
}

function backToControls(panel: Locator): Locator {
  return panel.getByRole("link", { name: TIMER_COPY.backToControls });
}

async function openPreferences(page: Page): Promise<Locator> {
  await preferencesButton(page).click();
  return preferences(page);
}

// Measures the rows once the panel is open and its link can be followed.
async function expectFirstRow(panel: Locator): Promise<void> {
  const back = backToControls(panel);
  await expect(back).toBeVisible();
  await expect(back).toHaveAttribute("href", TIMER_PATH);
  const box = await back.boundingBox();
  const copy = await panel
    .getByRole("button", { name: TIMER_COPY.copyLink })
    .boundingBox();
  if (box === null || copy === null) {
    throw new Error(
      "Back to controls and Copy link must show in Timer preferences",
    );
  }
  expect(box.height).toBeGreaterThanOrEqual(TARGET_SIZE);
  expect(box.y + box.height).toBeLessThanOrEqual(copy.y);
}

test.describe("use_case_timer_return_to_setup", () => {
  test("Timer preferences offers Back to controls first in the docked panel", {
    tag: "@visual-pointer",
  }, async ({ account, page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await logIn(page, account, SHARED_TIMER);
    const panel = await openPreferences(page);
    await expect(panel).toBeVisible();
    expect(await panel.evaluate((dialog) => dialog.matches(":modal"))).toBe(
      false,
    );
    await expectFirstRow(panel);
  });

  for (const { work, rest } of [
    { work: 25, rest: 5 },
    { work: 52, rest: 7 },
  ]) {
    test(`Back to controls opens setup with ${work} minutes of work and ${rest} of break`, {
      tag: "@navigation-context",
    }, async ({ page }) => {
      await page.goto(`/timer/${work}/${rest}/0`);
      await expect(page.getByRole("timer")).toBeVisible();
      await backToControls(await openPreferences(page)).click();

      await expect(page).toHaveURL(TIMER_PATH);
      await expect(
        page.getByRole("combobox", { name: TIMER_COPY.workLabel }),
      ).toHaveValue(String(work));
      await expect(
        page.getByRole("combobox", { name: TIMER_COPY.breakLabel }),
      ).toHaveValue(String(rest));
    });
  }

  test.describe("at 320 px", () => {
    test.use({
      viewport: { width: PHONE_WIDTH, height: PHONE_HEIGHT },
      hasTouch: true,
      reducedMotion: "reduce",
    });

    test("Back to controls closes the drawer and setup fits on the phone", {
      tag: ["@visual-pointer", "@webkit"],
    }, async ({ page }) => {
      await page.goto(SHARED_TIMER);
      const drawer = await openPreferences(page);
      await expectFirstRow(drawer);
      const back = backToControls(drawer);
      const fits = await back.evaluate((link) => {
        const { left, right } = link.getBoundingClientRect();
        return left >= 0 && right <= document.documentElement.clientWidth;
      });
      expect(fits).toBe(true);

      await back.tap();

      await expect(page).toHaveURL(TIMER_PATH);
      await expect(drawer).toBeHidden();
      await expect(
        page.getByRole("combobox", { name: TIMER_COPY.workLabel }),
      ).toBeVisible();
      const width = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(width).toBeLessThanOrEqual(PHONE_WIDTH);
    });
  });

  test("A signed-out visitor sees Back to controls", {
    tag: "@discoverability",
  }, async ({ context, page }) => {
    await page.goto(SHARED_TIMER);
    const panel = await openPreferences(page);
    const back = backToControls(panel);
    await expect(back).toBeVisible();

    const [newTab] = await Promise.all([
      context.waitForEvent("page"),
      back.click({ modifiers: ["ControlOrMeta"] }),
    ]);
    await expect(newTab).toHaveURL(TIMER_PATH);
    await expect(page).toHaveURL(SHARED_TIMER);
    await expect(panel).toBeVisible();
  });

  test("Starting a new timer leaves the other person on the original schedule", {
    tag: "@product-outcome",
  }, async ({ page, newDevice }) => {
    await page.goto(SHARED_TIMER);
    const other = await (await newDevice()).newPage();
    await other.clock.setFixedTime(SHARED_BREAK_START_MS);
    await other.goto(SHARED_TIMER);
    const countdown = other.getByRole("timer");
    await expect(countdown).toHaveText("10:00");

    await backToControls(await openPreferences(page)).click();
    const work = page.getByRole("combobox", { name: TIMER_COPY.workLabel });
    await waitForHydrated(work);
    await work.selectOption("25");
    await page
      .getByRole("button", { name: TIMER_COPY.start, exact: true })
      .click();
    await expect(page).toHaveURL(NEW_TIMER);

    await expect(other).toHaveURL(SHARED_TIMER);
    await expect(
      other.getByRole("heading", {
        name: TIMER_COPY.phase("break"),
        exact: true,
      }),
    ).toBeVisible();
    await expect(countdown).toHaveText("10:00");
    await other.reload();
    await expect(countdown).toHaveText("10:00");
  });

  test("An unknown timer offers setup directly", {
    tag: "@discoverability",
  }, async ({ page }) => {
    await page.goto(UNKNOWN_TIMER);
    await expect(
      page.getByRole("link", { name: TIMER_COPY.invalidAction }),
    ).toHaveAttribute("href", TIMER_PATH);
    await expect(preferencesButton(page)).toHaveCount(0);
  });

  test("A quest's running timer keeps its controls in the quest panel", {
    tag: "@discoverability",
  }, async ({ page, testData }) => {
    await page.setViewportSize({ width: PHONE_WIDTH, height: PHONE_HEIGHT });
    const quest = await testData.quest("Garden");
    await logIn(page, testData.account, `/quests/${quest.id}`);
    await page
      .getByRole("button", { name: QUEST_OVERVIEW_COPY.panel.expand })
      .click();
    await page
      .getByRole("button", { name: TIMER_COPY.start, exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: TIMER_COPY.startAgain }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: TIMER_COPY.backToControls }),
    ).toHaveCount(0);
  });
});
