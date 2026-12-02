// Issue #1328's scenarios, one test each, through the built site: Break
// for offers 3 and 5 minutes on the Timer page and in the quest panel, and
// a timer link may name any whole number of minutes for either period. The
// page's clock is held still where a scenario counts the time left, and
// moved on where time passes.

import { expect, type Locator, type Page } from "@playwright/test";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { questPanel } from "../support/parts/quest-panel/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import {
  click,
  open as openPage,
  select,
  whenHydrated,
} from "../support/stable/playwright.ts";

const MS_PER_MINUTE = 60_000;
// The lengths each menu offers, in minutes, shortest first.
const WORK_MENU = ["10", "15", "25", "30", "45", "50", "60", "120"];
const BREAK_MENU = ["3", "5", "10", "15", "25", "30", "45", "50", "60", "120"];
const POMODORO = 25;
const SHORT_BREAK = 5;
const FINE_WORK = 52;
const FINE_BREAK = 7;

// The setup's Work for and Break for menus, within scope.
function menus(scope: Page | Locator): {
  readonly work: Locator;
  readonly rest: Locator;
} {
  return {
    work: scope.getByRole(...named("combobox", TIMER_COPY.workLabel)),
    rest: scope.getByRole(...named("combobox", TIMER_COPY.breakLabel)),
  };
}

// Check the labels and values in the same order the menu offers them.
async function expectOffered(
  menu: Locator,
  minutes: readonly string[],
): Promise<void> {
  const options = menu.getByRole("option", { includeHidden: true });
  await expect(options).toHaveText(
    minutes.map((value) => TIMER_COPY.minutes(Number(value))),
  );
  expect(
    await options.evaluateAll((elements) =>
      elements.map((option) => option.getAttribute("value")),
    ),
  ).toStrictEqual(minutes);
}

// Holds the page's clock still at nowMs.
async function holdClockAt(page: Page, nowMs: number): Promise<void> {
  await page.clock.setFixedTime(nowMs);
}

// The running timer's heading for phase.
function phaseHeading(page: Page, phase: "Work" | "Break"): Locator {
  return page.getByRole(...named("heading", phase, { level: 2 }));
}

// The running timer's countdown.
function countdown(page: Page): Locator {
  return page.getByRole(...named("timer", TIMER_COPY.remainingLabel));
}

test.describe("use_case_timer_start", () => {
  test("the Break for menu offers 3 and 5 minutes", {
    tag: "@product-outcome",
  }, async ({ page }) => {
    await openPage(page, "/timer");
    const { work, rest } = menus(page);
    await whenHydrated(work);
    await expect(rest).toBeVisible();

    await expectOffered(rest, BREAK_MENU);
    await expectOffered(work, WORK_MENU);
  });

  test("a 5-minute break follows work", {
    tag: "@product-outcome",
  }, async ({ page }) => {
    const startMs = Date.now();
    await holdClockAt(page, startMs);
    await openPage(page, "/timer");
    const { work, rest } = menus(page);
    await select(work, String(POMODORO));
    await select(rest, String(SHORT_BREAK));
    await click(page.getByRole(...named("button", TIMER_COPY.start)));
    await expect(phaseHeading(page, "Work")).toBeVisible();
    await expect(countdown(page)).toHaveText("25:00");

    await holdClockAt(page, startMs + POMODORO * MS_PER_MINUTE);
    await expect(phaseHeading(page, "Break")).toBeVisible();
    await expect(countdown(page)).toHaveText("05:00");

    await holdClockAt(page, startMs + (POMODORO + SHORT_BREAK) * MS_PER_MINUTE);
    await expect(phaseHeading(page, "Work")).toBeVisible();
    await expect(countdown(page)).toHaveText("25:00");
  });

  test("the default stays the same", {
    tag: "@product-outcome",
  }, async ({ page }) => {
    await openPage(page, "/timer");
    const { work, rest } = menus(page);
    await whenHydrated(work);

    await expect(work).toHaveValue("50");
    await expect(rest).toHaveValue("10");
  });
});

test.describe("use_case_timer_quest_panel", () => {
  test("the quest panel offers the same breaks", {
    tag: "@product-outcome",
  }, async ({ account, page, testData }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    const quest = await testData.quest("Thesis");
    await logIn(page, account, `/quests/${quest.id}`);
    await questPanel.open(page);
    const timer = page.getByRole(...named("region", TIMER_COPY.heading));
    const { work, rest } = menus(timer);
    await expect(rest).toBeVisible();

    await expectOffered(rest, BREAK_MENU);
    await expectOffered(work, WORK_MENU);
  });
});

test.describe("use_case_timer_join_link", () => {
  test("a link with fine-tuned lengths opens", {
    tag: "@product-outcome",
  }, async ({ page }) => {
    const startMs = Date.now();
    await holdClockAt(page, startMs);
    await openPage(
      page,
      `/timer/${FINE_WORK.toString(10)}/${FINE_BREAK.toString(10)}/${startMs.toString(10)}`,
    );

    await expect(phaseHeading(page, "Work")).toBeVisible();
    await expect(countdown(page)).toHaveText("52:00");
    await expect(
      page.getByText(TIMER_COPY.scheduleName(FINE_WORK, FINE_BREAK)),
    ).toBeVisible();

    await holdClockAt(page, startMs + FINE_WORK * MS_PER_MINUTE);
    await expect(phaseHeading(page, "Break")).toBeVisible();
    await expect(countdown(page)).toHaveText("07:00");
  });

  test("leading zeros are allowed", {
    tag: "@product-outcome",
  }, async ({ page }) => {
    const startMs = Date.now();
    await holdClockAt(page, startMs);
    await openPage(page, `/timer/025/05/${startMs.toString(10)}`);

    await expect(phaseHeading(page, "Work")).toBeVisible();
    await expect(countdown(page)).toHaveText("25:00");
    await expect(
      page.getByText(TIMER_COPY.scheduleName(POMODORO, SHORT_BREAK)),
    ).toBeVisible();
  });

  for (const [work, rest] of [
    ["0", "10"],
    ["50", "0"],
    ["-5", "10"],
    ["2.5", "10"],
    ["ten", "10"],
  ] as const) {
    test(`refuses a timer link with work ${work}, break ${rest}`, {
      tag: "@feedback-recovery",
    }, async ({ page }) => {
      await openPage(page, `/timer/${work}/${rest}/0`);

      await expect(
        page.getByRole(...named("heading", TIMER_COPY.invalidHeading)),
      ).toBeVisible();
      await expect(
        page.getByRole(...named("link", TIMER_COPY.invalidAction)),
      ).toHaveAttribute("href", "/timer");
      await expect(countdown(page)).toHaveCount(0);
    });
  }
});

test.describe("use_case_timer_return_to_setup", () => {
  test("setup keeps a fine-tuned length", {
    tag: "@product-outcome",
  }, async ({ page }) => {
    const startMs = Date.now();
    await holdClockAt(page, startMs);
    await openPage(
      page,
      `/timer/${FINE_WORK.toString(10)}/${FINE_BREAK.toString(10)}/${startMs.toString(10)}`,
    );
    await expect(phaseHeading(page, "Work")).toBeVisible();
    await expect(countdown(page)).toHaveText("52:00");

    await click(
      page
        .getByRole(...named("navigation", SITE_COPY.breadcrumbs))
        .getByRole(...named("link", TIMER_COPY.heading)),
    );
    await expect(page).toHaveURL("/timer");

    const { work, rest } = menus(page);
    await expect(work).toHaveValue(String(FINE_WORK));
    await expect(rest).toHaveValue(String(FINE_BREAK));
    await expectOffered(rest, [
      "3",
      "5",
      String(FINE_BREAK),
      ...BREAK_MENU.slice(2),
    ]);
  });
});
