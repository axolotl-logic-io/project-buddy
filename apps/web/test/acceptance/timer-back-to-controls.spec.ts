import { expect, type Locator } from "@playwright/test";
import { TIMER_PATH } from "@/timer/schedule.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { questPanel } from "../support/parts/quest-panel/playwright.ts";
import { timerPreferences } from "../support/parts/timer-preferences/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import {
  boxOf,
  click,
  open,
  reduceMotion,
  revisit,
  select,
  tap,
} from "../support/stable/playwright.ts";

const SHARED_WORK_MINUTES = 50;
const SHARED_TIMER = `/timer/${SHARED_WORK_MINUTES.toString(10)}/10/0`;
const UNKNOWN_TIMER = "/timer/50/0/0";
const PHONE_WIDTH = 320;
const PHONE_HEIGHT = 568;
const TARGET_SIZE = 44;
const MS_PER_MINUTE = 60_000;
const SHARED_BREAK_START_MS: number = SHARED_WORK_MINUTES * MS_PER_MINUTE;
const NEW_TIMER = /\/timer\/25\/10\/\d+$/u;

// Measures the rows once the panel is open and its link can be followed.
async function expectFirstRow(panel: Locator): Promise<void> {
  const back = timerPreferences.backToControls(panel);
  await expect(back).toBeVisible();
  await expect(back).toHaveAttribute("href", TIMER_PATH);
  const box = await boxOf(back);
  const copy = await boxOf(
    panel.getByRole(...named("button", TIMER_COPY.copyLink)),
  );
  expect(box.height).toBeGreaterThanOrEqual(TARGET_SIZE);
  expect(box.y + box.height).toBeLessThanOrEqual(copy.y);
}

test.describe("use_case_timer_return_to_setup", () => {
  test("the docked Timer preferences offers Back to controls first", {
    tag: "@visual-pointer",
  }, async ({ account, page }) => {
    await reduceMotion(page);
    await logIn(page, account, SHARED_TIMER);
    const panel = await timerPreferences.open(page);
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
    test(`choosing Back to controls opens setup with ${work.toString(10)} minutes of work and ${rest.toString(10)} of break`, {
      tag: "@navigation-context",
    }, async ({ page }) => {
      await open(page, `/timer/${work.toString(10)}/${rest.toString(10)}/0`);
      await expect(page.getByRole("timer")).toBeVisible();
      await click(
        timerPreferences.backToControls(await timerPreferences.open(page)),
      );

      await expect(page).toHaveURL(TIMER_PATH);
      await expect(
        page.getByRole(...named("combobox", TIMER_COPY.workLabel)),
      ).toHaveValue(String(work));
      await expect(
        page.getByRole(...named("combobox", TIMER_COPY.breakLabel)),
      ).toHaveValue(String(rest));
    });
  }

  test.describe("at 320 px", () => {
    test.use({
      viewport: { width: PHONE_WIDTH, height: PHONE_HEIGHT },
      hasTouch: true,
      reducedMotion: "reduce",
    });

    test("choosing Back to controls closes the drawer and setup fits on the phone", {
      tag: ["@visual-pointer", "@webkit"],
    }, async ({ page }) => {
      await open(page, SHARED_TIMER);
      const drawer = await timerPreferences.open(page);
      await expectFirstRow(drawer);
      const back = timerPreferences.backToControls(drawer);
      const fits = await back.evaluate((link) => {
        const { left, right } = link.getBoundingClientRect();
        return left >= 0 && right <= document.documentElement.clientWidth;
      });
      expect(fits).toBe(true);

      await tap(back);

      await expect(page).toHaveURL(TIMER_PATH);
      await expect(drawer).toBeHidden();
      await expect(
        page.getByRole(...named("combobox", TIMER_COPY.workLabel)),
      ).toBeVisible();
      const width = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(width).toBeLessThanOrEqual(PHONE_WIDTH);
    });
  });

  test("a signed-out visitor sees Back to controls", {
    tag: "@discoverability",
  }, async ({ context, page }) => {
    await open(page, SHARED_TIMER);
    const panel = await timerPreferences.open(page);
    const back = timerPreferences.backToControls(panel);
    await expect(back).toBeVisible();

    const [newTab] = await Promise.all([
      context.waitForEvent("page"),
      click(back, { modifiers: ["ControlOrMeta"] }),
    ]);
    await expect(newTab).toHaveURL(TIMER_PATH);
    await expect(page).toHaveURL(SHARED_TIMER);
    await expect(panel).toBeVisible();
  });

  test("starting a new timer leaves the other person on the original schedule", {
    tag: "@product-outcome",
  }, async ({ page, newDevice }) => {
    await open(page, SHARED_TIMER);
    const other = await (await newDevice()).newPage();
    await other.clock.setFixedTime(SHARED_BREAK_START_MS);
    await open(other, SHARED_TIMER);
    const countdown = other.getByRole("timer");
    await expect(countdown).toHaveText("10:00");

    await click(
      timerPreferences.backToControls(await timerPreferences.open(page)),
    );
    const work = page.getByRole(...named("combobox", TIMER_COPY.workLabel));
    await select(work, "25");
    await click(page.getByRole(...named("button", TIMER_COPY.start)));
    await expect(page).toHaveURL(NEW_TIMER);

    await expect(other).toHaveURL(SHARED_TIMER);
    await expect(
      other.getByRole(...named("heading", TIMER_COPY.phase("break"))),
    ).toBeVisible();
    await expect(countdown).toHaveText("10:00");
    await revisit(other, "reload");
    await expect(countdown).toHaveText("10:00");
  });

  test("an unknown timer offers setup directly", {
    tag: "@discoverability",
  }, async ({ page }) => {
    await open(page, UNKNOWN_TIMER);
    await expect(
      page.getByRole(...named("link", TIMER_COPY.invalidAction)),
    ).toHaveAttribute("href", TIMER_PATH);
    await expect(timerPreferences.trigger(page)).toHaveCount(0);
  });

  test("a quest's running timer keeps its controls in the quest panel", {
    tag: "@discoverability",
  }, async ({ page, testData }) => {
    await page.setViewportSize({ width: PHONE_WIDTH, height: PHONE_HEIGHT });
    const quest = await testData.quest("Garden");
    await logIn(page, testData.account, `/quests/${quest.id}`);
    await questPanel.open(page);
    await click(page.getByRole(...named("button", TIMER_COPY.start)));
    await expect(
      page.getByRole(...named("button", TIMER_COPY.startAgain)),
    ).toBeVisible();
    await expect(
      page.getByRole(...named("link", TIMER_COPY.backToControls)),
    ).toHaveCount(0);
  });
});
