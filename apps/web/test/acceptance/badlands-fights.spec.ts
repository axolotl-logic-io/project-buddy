// Issues #1386 and #1446, one acceptance test per scenario.
import { expect, type Locator, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client.ts";
import { fighters } from "@/db/tables/fights.ts";
import { listItems } from "@/db/tables/lists.ts";
import { badlandsHref } from "@/fights/fight-view.ts";
import type { Monster } from "@/fights/monsters.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { EXPERIENCE_COPY } from "@/ui/copy/experience.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import {
  BURNOUT_WISP,
  fixtureMonster,
  SKELETON,
  SNOOZE_IMP,
} from "../support/fights-test-kit.ts";
import { sitePanel } from "../support/parts/site-panel/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import { boxOf, click, open } from "../support/stable/playwright.ts";
import {
  checkOffAt,
  taskIdentity,
} from "../support/test-database/check-off-test-kit.ts";
import { seedFight } from "../support/test-database/fight-test-kit.ts";
import {
  BANK,
  daysAgo,
  type Life,
  life,
  STRETCH,
  seedHits,
  seedWounds,
  stretchSquare,
} from "./badlands-fight-test-kit.ts";

const OLDER_FIGHT_DAYS_AGO = 3;
const NEAR_SLAYING = 6;
const SNOOZE_IMP_HIT_POINTS = 7;
const WOUND_MISSES = 4;
const MISSES_TO_ONE = 33;

function health(page: Page): Locator {
  return page.getByRole(...named("meter", HEALTH_COPY.health));
}

function hitPoints(page: Page, monster: Monster): Locator {
  return page.getByRole(...named("meter", FIGHTS_COPY.meter(monster)));
}

function chooseFight(page: Page): Locator {
  return page.getByRole(
    ...named("button", FIGHTS_COPY.fightMonster(SKELETON.name)),
  );
}

async function openLog(page: Page): Promise<void> {
  const panel = await sitePanel.open(page);
  await click(panel.getByRole(...named("link", HEALTH_COPY.logLink)));
}

function tasksPath({ quest, tasksId }: Life): string {
  return `/quests/${quest.id}?section=${tasksId}`;
}

function bankCheckbox(page: Page, checked: boolean): Locator {
  return page
    .getByRole("listitem")
    .filter({ has: page.getByText(BANK, { exact: true }) })
    .getByRole("checkbox", { checked });
}

async function checkOffBank(page: Page, setup: Life): Promise<void> {
  await open(page, tasksPath(setup));
  await click(bankCheckbox(page, false));
  await expect(
    page.getByRole(...named("button", LISTS_COPY.undo)),
  ).toBeEnabled();
  await open(page, "/");
}

test.describe("use_case_badlands_fight", () => {
  test("no task in scope, no fight", { tag: "@discoverability" }, async ({
    account,
    page,
  }) => {
    await logIn(page, account);
    await open(page, badlandsHref());
    await expect(
      page.getByText(FIGHTS_COPY.requiredWork(SKELETON, false)),
    ).toBeVisible();
    await expect(chooseFight(page)).toBeDisabled();
  });

  test("a missed day outside a fight does no damage", async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedFight(
      account,
      SNOOZE_IMP.id,
      daysAgo(setup, OLDER_FIGHT_DAYS_AGO),
      {
        fledAt: daysAgo(setup, OLDER_FIGHT_DAYS_AGO, 1),
      },
    );
    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", "100");
  });

  test("a missed day in a fight costs the attack power", async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedFight(account, SNOOZE_IMP.id, daysAgo(setup, 1, 1));
    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", "97");
    await openLog(page);
    await expect(
      page
        .getByRole("row")
        .filter({ hasText: ACTIVITY_LOG_COPY.attacked(SNOOZE_IMP.name) }),
    ).toContainText(STRETCH);
  });

  test("a recurring check-off hits the monster", async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedFight(account, SNOOZE_IMP.id, daysAgo(setup, 0, 1));
    await logIn(page, account);
    const today = stretchSquare(page, setup);
    await expect(today).toBeVisible();
    await expect(page.getByText(BANK, { exact: true })).toHaveCount(0);
    await click(today);
    const feedback = page.getByRole(
      ...named("status", EXPERIENCE_COPY.heading),
    );
    await expect(feedback).toContainText("+3 experience");
    await expect(feedback).toContainText("1 damage dealt");
    await expect(
      feedback.getByRole(...named("img", SNOOZE_IMP.name)),
    ).toBeVisible();
    await expect(feedback).not.toContainText("health");
    await expect(hitPoints(page, SNOOZE_IMP)).toHaveAttribute("value", "6");
    await expect(health(page)).toHaveAttribute("value", "100");
  });

  test("a late check-off hits in its period and takes back the damage", async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedFight(account, SNOOZE_IMP.id, daysAgo(setup, 1, 1));
    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", "97");
    await click(stretchSquare(page, setup, 1));
    await expect(hitPoints(page, SNOOZE_IMP)).toHaveAttribute("value", "6");
    await expect(health(page)).toHaveAttribute("value", "100");
  });

  test("a recurring check-off heals outside a fight", async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedWounds(setup, WOUND_MISSES);
    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", "88");
    await click(stretchSquare(page, setup));
    const feedback = page.getByRole(
      ...named("status", EXPERIENCE_COPY.heading),
    );
    await expect(feedback).toContainText("+3 experience");
    await expect(feedback).toContainText("+3 health");
    await expect(feedback).not.toContainText("damage dealt");
    await expect(health(page)).toHaveAttribute("value", "91");
  });

  test("a one-off check-off against an immune monster leaves health and hit points unchanged", async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedWounds(setup, WOUND_MISSES);
    const ghoul = fixtureMonster("ghoul");
    await seedFight(account, ghoul.id, daysAgo(setup, 0, 1));
    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", "88");
    await checkOffBank(page, setup);
    await expect(hitPoints(page, ghoul)).toHaveAttribute("value", "9");
    await expect(health(page)).toHaveAttribute("value", "88");
  });

  test("unchecking a one-off task takes back its hit", {
    tag: "@feedback-recovery",
  }, async ({ account, page, testData: data }) => {
    const setup = await life(account, data);
    await seedWounds(setup, WOUND_MISSES);
    await seedFight(account, BURNOUT_WISP.id, daysAgo(setup, 0, 1));
    await logIn(page, account);
    await checkOffBank(page, setup);
    await expect(hitPoints(page, BURNOUT_WISP)).toHaveAttribute("value", "5");
    await open(page, tasksPath(setup));
    await click(bankCheckbox(page, true));
    await expect(bankCheckbox(page, false)).toBeEnabled();
    await open(page, "/");
    await expect(hitPoints(page, BURNOUT_WISP)).toHaveAttribute("value", "6");
    await expect(health(page)).toHaveAttribute("value", "88");
  });

  test("a one-off check-off deals two damage during a Skeleton fight", async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedWounds(setup, WOUND_MISSES);
    await getDb()
      .update(listItems)
      .set({ createdAt: daysAgo(setup, 1) })
      .where(eq(listItems.id, setup.bank.id));
    await checkOffAt(account, setup.quest, taskIdentity(setup.bank), {
      at: daysAgo(setup, 1, 1),
      timeZone: setup.timeZone,
    });
    await logIn(page, account, badlandsHref());
    await click(chooseFight(page));
    await click(page.getByRole(...named("link", FIGHTS_COPY.fightOnHome)));
    await expect(hitPoints(page, SKELETON)).toHaveAttribute("value", "6");

    await open(page, tasksPath(setup));
    await click(bankCheckbox(page, true));
    await expect(bankCheckbox(page, false)).toBeEnabled();
    await checkOffBank(page, setup);
    await expect(hitPoints(page, SKELETON)).toHaveAttribute("value", "4");
  });

  test("tonight counts only tasks in a fight", async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedFight(account, BURNOUT_WISP.id, daysAgo(setup, 0, 1));
    await logIn(page, account);
    await openLog(page);
    const tonight = page
      .getByRole("row")
      .filter({ hasText: ACTIVITY_LOG_COPY.tonight });
    await expect(tonight).toContainText("Burnout Wisp bites at midnight");
    await expect(tonight).toContainText("−2");
  });
});

test.describe("use_case_activity_log", () => {
  test("the Activity Log shows a recurring hit beside its healing", async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedWounds(setup, WOUND_MISSES);
    await seedFight(account, SNOOZE_IMP.id, daysAgo(setup, 0, 1));
    await logIn(page, account);
    await click(stretchSquare(page, setup));
    await expect(health(page)).toHaveAttribute("value", "91");
    await openLog(page);
    const row = page
      .getByRole("row")
      .filter({ hasText: `Checked off ${STRETCH}` });
    await expect(row).toContainText("hit the Snooze Imp");
    await expect(row.getByRole(...named("cell", "+3"))).toHaveCount(2);
  });
});

test.describe("use_case_slay_monster", () => {
  test("slaying a monster", async ({ account, page, testData: data }) => {
    const setup = await life(account, data);
    await seedFight(account, SNOOZE_IMP.id, daysAgo(setup, NEAR_SLAYING, 1));
    await seedHits(setup, NEAR_SLAYING);
    await logIn(page, account);
    await expect(hitPoints(page, SNOOZE_IMP)).toHaveAttribute("value", "1");
    await click(stretchSquare(page, setup));
    const feedback = page.getByRole(
      ...named("status", EXPERIENCE_COPY.heading),
    );
    await expect(feedback).toContainText(EXPERIENCE_COPY.slew(SNOOZE_IMP.name));
    await expect(feedback).toContainText("+10 experience");
    await expect(hitPoints(page, SNOOZE_IMP)).toHaveCount(0);
    await open(page, badlandsHref());
    await expect(chooseFight(page)).toBeVisible();
    await open(page, "/");
    await openLog(page);
    await expect(
      page.getByRole("row").filter({ hasText: "Slew the Snooze Imp" }),
    ).toContainText("+7");
  });

  test("unchecking the last hit takes back the slaying", async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedFight(account, SNOOZE_IMP.id, daysAgo(setup, NEAR_SLAYING, 1));
    await seedHits(setup, SNOOZE_IMP_HIT_POINTS, true);
    await logIn(page, account);
    await expect(
      page.getByText("30 experience", { exact: true }),
    ).toBeVisible();
    await click(stretchSquare(page, setup));
    await expect(hitPoints(page, SNOOZE_IMP)).toHaveAttribute("value", "1");
    await expect(
      page.getByText("20 experience", { exact: true }),
    ).toBeVisible();
    await openLog(page);
    await expect(
      page.getByRole("row").filter({ hasText: "Slew the Snooze Imp" }),
    ).toHaveCount(0);
  });
});

test.describe("use_case_defeated", () => {
  test("check-offs restore health after defeat", {
    tag: "@feedback-recovery",
  }, async ({ account, page, testData: data }) => {
    const setup = await life(account, data);
    await seedWounds(setup, MISSES_TO_ONE);
    await seedFight(account, SNOOZE_IMP.id, daysAgo(setup, 1, 1));
    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", "0");
    await open(page, badlandsHref());
    await expect(page.getByText(FIGHTS_COPY.noHealth)).toBeVisible();
    await open(page, "/");
    await checkOffBank(page, setup);
    await expect(health(page)).toHaveAttribute("value", "0");
    await click(stretchSquare(page, setup));
    await expect(health(page)).toHaveAttribute("value", "3");
    await expect(hitPoints(page, SNOOZE_IMP)).toHaveCount(0);
    await openLog(page);
    await expect(
      page.getByRole("row").filter({ hasText: "Snooze Imp defeated you" }),
    ).toBeVisible();
  });
});

test.describe("use_case_flee", () => {
  test("fleeing stops the damage", async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    const fight = await seedFight(account, SNOOZE_IMP.id, daysAgo(setup, 1, 1));
    await getDb()
      .update(listItems)
      .set({ createdAt: daysAgo(setup, 0) })
      .where(eq(listItems.id, setup.stretch.id));
    await logIn(page, account);
    const dailies = page.getByRole(
      ...named("heading", CADENCE_COPY.words("daily").heading),
    );
    const before = await boxOf(dailies);
    await click(page.getByRole(...named("button", FIGHTS_COPY.flee)));
    const notice = page
      .getByRole("status")
      .filter({ hasText: FIGHTS_COPY.fled(SNOOZE_IMP.name) });
    await expect(notice).toBeVisible();
    const nextFight = await boxOf(
      page.getByRole(...named("link", FIGHTS_COPY.choose)),
    );
    const message = await boxOf(notice);
    expect(message.x).toBeGreaterThan(nextFight.x + nextFight.width);
    expect(message.y).toBeLessThan(nextFight.y + nextFight.height);
    const undo = page.getByRole(...named("button", LISTS_COPY.undo));
    const undoBox = await boxOf(undo);
    expect(undoBox.y).toBe(nextFight.y);
    await expect(
      page.getByText("No change to health or experience.", { exact: true }),
    ).toHaveCount(0);
    expect((await boxOf(dailies)).y).toBe(before.y);
    // Place the saved Flee and the task before yesterday's midnight, then
    // refresh the page's reads without checking off the missed period.
    await getDb()
      .update(fighters)
      .set({ leftAt: daysAgo(setup, 1, 2) })
      .where(eq(fighters.fightId, fight));
    await getDb()
      .update(listItems)
      .set({ createdAt: daysAgo(setup, 1) })
      .where(eq(listItems.id, setup.stretch.id));
    await checkOffBank(page, setup);
    await expect(health(page)).toHaveAttribute("value", "100");
    await openLog(page);
    await expect(
      page
        .getByRole("row")
        .filter({ hasText: ACTIVITY_LOG_COPY.attacked(SNOOZE_IMP.name) }),
    ).toHaveCount(0);
  });

  test("fleeing can be undone", { tag: "@feedback-recovery" }, async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedFight(account, SNOOZE_IMP.id, daysAgo(setup, 2, 1));
    await seedHits(setup, 2);
    await logIn(page, account);
    await expect(hitPoints(page, SNOOZE_IMP)).toHaveAttribute("value", "5");
    await click(page.getByRole(...named("button", FIGHTS_COPY.flee)));
    await click(page.getByRole(...named("button", LISTS_COPY.undo)));
    await expect(hitPoints(page, SNOOZE_IMP)).toHaveAttribute("value", "5");
    const notice = page.getByRole("status").filter({
      hasText: FIGHTS_COPY.fleeUndone,
    });
    await expect(notice).toBeVisible();
    await click(page.getByRole(...named("link", FIGHTS_COPY.badlands)));
    await click(page.getByRole(...named("link", FIGHTS_COPY.fightOnHome)));
    await expect(hitPoints(page, SNOOZE_IMP)).toHaveAttribute("value", "5");
    await expect(notice).toHaveCount(0);
  });
});
