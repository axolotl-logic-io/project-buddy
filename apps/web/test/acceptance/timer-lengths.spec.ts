// Issue #1328's scenarios, one test each, through the built site: Break
// for offers 3 and 5 minutes on the Timer page and in the quest panel, and
// a timer link may name any whole number of minutes for either period. The
// page's clock is held still where a scenario counts the time left, and
// moved on where time passes.
import { expect, type Locator, type Page } from "@playwright/test";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { settled, waitForHydrated } from "../system/page-helpers.ts";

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
    work: scope.getByRole("combobox", { name: TIMER_COPY.workLabel }),
    rest: scope.getByRole("combobox", { name: TIMER_COPY.breakLabel }),
  };
}

// The minutes a menu offers, in its order.
function offered(menu: Locator): Promise<string[]> {
  return menu
    .locator("option")
    .evaluateAll((options) =>
      options.map((option) => option.getAttribute("value") ?? ""),
    );
}

// Holds the page's clock still at nowMs.
async function holdClockAt(page: Page, nowMs: number): Promise<void> {
  await page.clock.setFixedTime(nowMs);
}

// The running timer's heading for phase.
function phaseHeading(page: Page, phase: "Work" | "Break"): Locator {
  return page.getByRole("heading", { level: 2, name: phase, exact: true });
}

// The running timer's countdown.
function countdown(page: Page): Locator {
  return page.getByRole("timer", { name: TIMER_COPY.remainingLabel });
}

test.describe("use_case_timer_start", () => {
  test("Break for offers 3 and 5 minutes", {
    tag: "@product-outcome",
  }, async ({ page }) => {
    await page.goto("/timer");
    const { work, rest } = menus(page);
    await waitForHydrated(work);

    expect(await offered(rest)).toEqual(BREAK_MENU);
    expect(await offered(work)).toEqual(WORK_MENU);
  });

  test("A 5-minute break follows work", {
    tag: "@product-outcome",
  }, async ({ page }) => {
    const startMs = Date.now();
    await holdClockAt(page, startMs);
    await page.goto("/timer");
    const { work, rest } = menus(page);
    await waitForHydrated(work);
    await work.selectOption(String(POMODORO));
    await rest.selectOption(String(SHORT_BREAK));
    await page.getByRole("button", { name: TIMER_COPY.start }).click();
    await expect(phaseHeading(page, "Work")).toBeVisible();
    await expect(countdown(page)).toHaveText("25:00");

    await holdClockAt(page, startMs + POMODORO * MS_PER_MINUTE);
    await expect(phaseHeading(page, "Break")).toBeVisible();
    await expect(countdown(page)).toHaveText("05:00");

    await holdClockAt(page, startMs + (POMODORO + SHORT_BREAK) * MS_PER_MINUTE);
    await expect(phaseHeading(page, "Work")).toBeVisible();
    await expect(countdown(page)).toHaveText("25:00");
  });

  test("The default stays the same", {
    tag: "@product-outcome",
  }, async ({ page }) => {
    await page.goto("/timer");
    const { work, rest } = menus(page);
    await waitForHydrated(work);

    await expect(work).toHaveValue("50");
    await expect(rest).toHaveValue("10");
  });
});

test.describe("use_case_timer_quest_panel", () => {
  test("The quest panel offers the same breaks", {
    tag: "@product-outcome",
  }, async ({ account, page, testData }) => {
    const quest = await testData.quest("Thesis");
    await logIn(page, account, `/quests/${quest.id}`);
    const { expand, collapse } = QUEST_OVERVIEW_COPY.panel;
    const close = page.getByRole("button", { name: collapse });
    const open = page.getByRole("button", { name: expand });
    await waitForHydrated(open.or(close));
    // The quest panel can hydrate after the site and open as it docks.
    await settled(page);
    if (!(await close.isVisible())) {
      await open.click();
    }
    const timer = page.getByRole("region", {
      name: TIMER_COPY.heading,
      exact: true,
    });
    const { work, rest } = menus(timer);
    await expect(rest).toBeVisible();

    expect(await offered(rest)).toEqual(BREAK_MENU);
    expect(await offered(work)).toEqual(WORK_MENU);
  });
});

test.describe("use_case_timer_join_link", () => {
  test("A link with fine-tuned lengths opens", {
    tag: "@product-outcome",
  }, async ({ page }) => {
    const startMs = Date.now();
    await holdClockAt(page, startMs);
    await page.goto(`/timer/${FINE_WORK}/${FINE_BREAK}/${startMs}`);

    await expect(phaseHeading(page, "Work")).toBeVisible();
    await expect(countdown(page)).toHaveText("52:00");
    await expect(
      page.getByText(TIMER_COPY.scheduleName(FINE_WORK, FINE_BREAK)),
    ).toBeVisible();

    await holdClockAt(page, startMs + FINE_WORK * MS_PER_MINUTE);
    await expect(phaseHeading(page, "Break")).toBeVisible();
    await expect(countdown(page)).toHaveText("07:00");
  });

  test("Leading zeros are allowed", {
    tag: "@product-outcome",
  }, async ({ page }) => {
    const startMs = Date.now();
    await holdClockAt(page, startMs);
    await page.goto(`/timer/025/05/${startMs}`);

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
    test(`Links that don't name a timer are refused: work ${work}, break ${rest}`, {
      tag: "@feedback-recovery",
    }, async ({ page }) => {
      await page.goto(`/timer/${work}/${rest}/0`);

      await expect(
        page.getByRole("heading", { name: TIMER_COPY.invalidHeading }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: TIMER_COPY.invalidAction }),
      ).toHaveAttribute("href", "/timer");
      await expect(countdown(page)).toHaveCount(0);
    });
  }
});

test.describe("use_case_timer_return_to_setup", () => {
  test("Setup keeps a fine-tuned length", {
    tag: "@product-outcome",
  }, async ({ page }) => {
    const startMs = Date.now();
    await holdClockAt(page, startMs);
    await page.goto(`/timer/${FINE_WORK}/${FINE_BREAK}/${startMs}`);
    await expect(phaseHeading(page, "Work")).toBeVisible();
    await expect(countdown(page)).toHaveText("52:00");

    await page
      .getByRole("navigation", { name: SITE_COPY.breadcrumbs })
      .getByRole("link", { name: TIMER_COPY.heading, exact: true })
      .click();
    await expect(page).toHaveURL("/timer");

    const { work, rest } = menus(page);
    await expect(work).toHaveValue(String(FINE_WORK));
    await expect(rest).toHaveValue(String(FINE_BREAK));
    expect(await offered(rest)).toEqual([
      "3",
      "5",
      String(FINE_BREAK),
      ...BREAK_MENU.slice(2),
    ]);
  });
});
