// Issue #1386, one acceptance test per scenario, through the built site.
import { expect, type Locator, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { saveTimeZone, type User } from "@/accounts/users-store.ts";
import { periodName } from "@/components/calendar-days.ts";
import { getDb } from "@/db/client.ts";
import { fightRecords } from "@/db/tables/fights.ts";
import { listItems } from "@/db/tables/lists.ts";
import type { Monster } from "@/fights/monsters.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import { writeListContents } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import type { Quest } from "@/quests/store.ts";
import {
  addDays,
  type Cadence,
  type LocalDate,
  localDate,
  startOfDate,
} from "@/streaks/streaks.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { CANDLE_MOTH, INK_IMP } from "../support/fights-test-kit.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { containing, named } from "../support/stable/named.ts";
import { click } from "../support/stable/playwright.ts";
import { checkOffAt } from "../support/test-database/check-off-test-kit.ts";
import {
  noonZone,
  testDatabaseTime,
} from "../support/test-database/clock-test-kit.ts";
import {
  type TestData,
  testData,
} from "../support/test-database/data-test-kit.ts";
import { seedHomeFight } from "../support/test-database/home-fight-test-kit.ts";

const HOUR = 3_600_000;
const WEEK = 7;
const PAST_HIT_HOUR = 8;
const FIRST_LOCK = 3;
const OLDER_FIGHT_DAYS_AGO = 3;
const NEAR_SLAYING = 6;
const INK_IMP_HIT_POINTS = 7;
const MISSES_TO_NINETY = 4;
const MISSES_TO_ONE = 33;
const RECURRING_CADENCE: Cadence = "daily";
const STRETCH = "Stretch";
const BANK = "Call the bank";

interface Life {
  readonly account: User;
  readonly quest: Quest;
  readonly stretch: ListItem;
  readonly today: LocalDate;
  readonly timeZone: string;
}

function daysAgo({ today, timeZone }: Life, days: number, hour = 0): Date {
  return new Date(
    startOfDate(addDays(today, -days), timeZone).getTime() + hour * HOUR,
  );
}

async function life(
  account: User,
  data: TestData,
  recurring = true,
): Promise<Life> {
  const now = await testDatabaseTime();
  const timeZone = noonZone(now);
  await saveTimeZone(account.id, timeZone);
  const quest = await data.quest("Life");
  const stretch = await data.task(quest, STRETCH);
  await data.task(quest, BANK);
  const tasks = (await readLists(account.id, quest.id)).at(0);
  if (tasks === undefined) {
    throw new Error("Life has no Tasks list");
  }
  if (recurring) {
    await writeListContents(account.id, quest.id, tasks.id, {
      kind: "recurring",
      id: stretch.id,
      cadence: "daily",
    });
  }
  const setup = {
    account,
    quest,
    stretch,
    today: localDate(now, timeZone),
    timeZone,
  };
  const added = daysAgo(setup, WEEK);
  await getDb()
    .update(listItems)
    .set({ createdAt: added, recurringSince: added })
    .where(eq(listItems.id, stretch.id));
  return setup;
}

function taskIdentity(task: ListItem): {
  readonly id: ListItem["id"];
  readonly number: number;
} {
  if (task.taskNumber === null) {
    throw new Error("The fixture has no task number");
  }
  return { id: task.id, number: task.taskNumber };
}

async function seedHits(
  setup: Life,
  hits: number,
  includesToday = false,
): Promise<void> {
  const { account, quest, stretch, timeZone } = setup;
  let firstDay = hits;
  if (includesToday) {
    firstDay -= 1;
  }
  const moments = Array.from({ length: hits }, (_, index) => ({
    at: daysAgo(setup, firstDay - index, PAST_HIT_HOUR),
    timeZone,
    cadence: RECURRING_CADENCE,
  }));
  await checkOffAt(account, quest, taskIdentity(stretch), ...moments);
}

async function seedWounds(setup: Life, missed: number): Promise<void> {
  const { account, quest, timeZone } = setup;
  const endedAt = daysAgo(setup, 2);
  await seedHomeFight(account, INK_IMP.id, daysAgo(setup, missed + 2), {
    outcome: "fled",
    endedAt,
    hits: [],
    damage: Array.from({ length: missed }, (_, index) => ({
      at: daysAgo(setup, missed + 1 - index),
      quest: { id: quest.id, name: quest.name },
      cadence: "daily",
      tasks: [STRETCH],
    })),
  });
  const data = testData(account);
  const first = await data.task(quest, "Earlier one-off A");
  const second = await data.task(quest, "Earlier one-off B");
  await Promise.all([
    checkOffAt(account, quest, taskIdentity(first), {
      at: daysAgo(setup, 2, 1),
      timeZone,
    }),
    checkOffAt(account, quest, taskIdentity(second), {
      at: daysAgo(setup, 2, 2),
      timeZone,
    }),
  ]);
}

function health(page: Page): Locator {
  return page.getByRole(...named("meter", HEALTH_COPY.health));
}

function hitPoints(page: Page, monster: Monster): Locator {
  return page.getByRole(...named("meter", FIGHTS_COPY.meter(monster.name)));
}

function chooseFight(page: Page): Locator {
  return page.getByRole(...named("button", FIGHTS_COPY.choose));
}

function stretchSquare(page: Page, setup: Life, days = 0): Locator {
  const period = periodName("daily", addDays(setup.today, -days));
  return page.getByRole(...named("button", HOME_COPY.square(STRETCH, period)));
}

async function openLog(page: Page): Promise<void> {
  await click(page.getByRole(...named("link", HEALTH_COPY.logLink)));
}

async function chooseInkImp(page: Page): Promise<void> {
  await click(chooseFight(page));
  await click(
    page.getByRole(...named("button", FIGHTS_COPY.fightMonster(INK_IMP.name))),
  );
}

test.describe("use_case_home_fight", () => {
  test("Starting a Home fight", { tag: "@product-outcome" }, async ({
    account,
    page,
    testData: data,
  }) => {
    await life(account, data);
    await logIn(page, account);
    await chooseInkImp(page);
    await expect(hitPoints(page, INK_IMP)).toHaveAttribute("value", "7");
    await expect(hitPoints(page, INK_IMP)).toHaveAttribute("max", "7");
    await expect(
      page.getByText(FIGHTS_COPY.attack(INK_IMP.attack), { exact: true }),
    ).toBeVisible();
  });

  test("A locked monster can't be chosen", { tag: "@discoverability" }, async ({
    account,
    page,
    testData: data,
  }) => {
    await life(account, data);
    await logIn(page, account);
    await click(chooseFight(page));
    const dialog = page.getByRole(...named("dialog", FIGHTS_COPY.choose));
    const wraith = dialog
      .getByRole("listitem")
      .filter({ hasText: "Dust Wraith" });
    await expect(
      wraith.getByText(FIGHTS_COPY.circle(FIRST_LOCK)),
    ).toBeVisible();
    await expect(wraith.getByRole("button")).toHaveCount(0);
  });

  test("No recurring task, no fight", { tag: "@discoverability" }, async ({
    account,
    page,
    testData: data,
  }) => {
    await life(account, data, false);
    await logIn(page, account);
    await expect(page.getByText(FIGHTS_COPY.noTasks)).toBeVisible();
    await expect(chooseFight(page)).toHaveCount(0);
  });

  test("A missed day outside a fight does no damage", {
    tag: "@product-outcome",
  }, async ({ account, page, testData: data }) => {
    const setup = await life(account, data);
    await seedHomeFight(
      account,
      INK_IMP.id,
      daysAgo(setup, OLDER_FIGHT_DAYS_AGO),
      {
        outcome: "fled",
        endedAt: daysAgo(setup, OLDER_FIGHT_DAYS_AGO, 1),
        hits: [],
        damage: [],
      },
    );
    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", "100");
  });

  test("A missed day in a fight costs the attack power", {
    tag: "@product-outcome",
  }, async ({ account, page, testData: data }) => {
    const setup = await life(account, data);
    await seedHomeFight(account, INK_IMP.id, daysAgo(setup, 1, 1));
    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", "97");
    await expect(
      page.getByRole(
        ...named("link", containing("Ink Imp hit you for Stretch")),
      ),
    ).toBeVisible();
  });

  test("A recurring check-off hits the monster", {
    tag: "@product-outcome",
  }, async ({ account, page, testData: data }) => {
    const setup = await life(account, data);
    await seedHomeFight(account, INK_IMP.id, daysAgo(setup, 0, 1));
    await logIn(page, account);
    await click(stretchSquare(page, setup));
    await expect(hitPoints(page, INK_IMP)).toHaveAttribute("value", "6");
    await expect(health(page)).toHaveAttribute("value", "100");
  });

  test("A late check-off hits in its period and takes back the damage", {
    tag: "@product-outcome",
  }, async ({ account, page, testData: data }) => {
    const setup = await life(account, data);
    await seedHomeFight(account, INK_IMP.id, daysAgo(setup, 1, 1));
    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", "97");
    await click(stretchSquare(page, setup, 1));
    await expect(hitPoints(page, INK_IMP)).toHaveAttribute("value", "6");
    await expect(health(page)).toHaveAttribute("value", "100");
  });

  test("A one-off check-off heals", { tag: "@product-outcome" }, async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedWounds(setup, MISSES_TO_NINETY);
    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", "90");
    await click(page.getByRole(...named("checkbox", BANK)));
    await expect(health(page)).toHaveAttribute("value", "91");
  });

  test("Tonight counts only tasks in a fight", {
    tag: "@product-outcome",
  }, async ({ account, page, testData: data }) => {
    const setup = await life(account, data);
    await seedHomeFight(account, CANDLE_MOTH.id, daysAgo(setup, 0, 1));
    await logIn(page, account);
    await openLog(page);
    const tonight = page
      .getByRole("row")
      .filter({ hasText: ACTIVITY_LOG_COPY.tonight });
    await expect(tonight).toContainText(STRETCH);
    await expect(tonight).toContainText("6 each at midnight");
    await expect(tonight).toContainText("−6");
  });
});

test.describe("use_case_slay_monster", () => {
  test("Slaying a monster", { tag: "@product-outcome" }, async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedHomeFight(account, INK_IMP.id, daysAgo(setup, NEAR_SLAYING, 1));
    await seedHits(setup, NEAR_SLAYING);
    await logIn(page, account);
    await expect(hitPoints(page, INK_IMP)).toHaveAttribute("value", "1");
    await click(stretchSquare(page, setup));
    await expect(chooseFight(page)).toBeVisible();
    await openLog(page);
    await expect(
      page.getByRole("row").filter({ hasText: "Slew the Ink Imp" }),
    ).toContainText("+7");
  });

  test("Unchecking the last hit takes back the slaying", {
    tag: "@product-outcome",
  }, async ({ account, page, testData: data }) => {
    const setup = await life(account, data);
    await seedHomeFight(account, INK_IMP.id, daysAgo(setup, NEAR_SLAYING, 1));
    await seedHits(setup, INK_IMP_HIT_POINTS, true);
    await logIn(page, account);
    await expect(
      page.getByText("30 experience", { exact: true }),
    ).toBeVisible();
    await click(stretchSquare(page, setup));
    await expect(hitPoints(page, INK_IMP)).toHaveAttribute("value", "1");
    await expect(
      page.getByText("20 experience", { exact: true }),
    ).toBeVisible();
    await openLog(page);
    await expect(
      page.getByRole("row").filter({ hasText: "Slew the Ink Imp" }),
    ).toHaveCount(0);
  });
});

test.describe("use_case_defeated", () => {
  test("Defeat keeps health at 0", { tag: "@feedback-recovery" }, async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedWounds(setup, MISSES_TO_ONE);
    await seedHomeFight(account, INK_IMP.id, daysAgo(setup, 1, 1));
    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", "0");
    await expect(page.getByText(FIGHTS_COPY.noHealth)).toBeVisible();
    await openLog(page);
    await expect(
      page.getByRole("row").filter({ hasText: "Ink Imp defeated you" }),
    ).toBeVisible();
  });
});

test.describe("use_case_flee", () => {
  test("Fleeing stops the damage", { tag: "@product-outcome" }, async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    const fight = await seedHomeFight(
      account,
      INK_IMP.id,
      daysAgo(setup, 1, 1),
    );
    await getDb()
      .update(listItems)
      .set({ createdAt: daysAgo(setup, 0) })
      .where(eq(listItems.id, setup.stretch.id));
    await logIn(page, account);
    await click(page.getByRole(...named("button", FIGHTS_COPY.flee)));
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: FIGHTS_COPY.fled(INK_IMP.name) }),
    ).toBeVisible();
    // Place the saved Flee and the task before yesterday's midnight, then
    // refresh the page's reads without checking off the missed period.
    await getDb()
      .update(fightRecords)
      .set({ fledAt: daysAgo(setup, 1, 2) })
      .where(eq(fightRecords.id, fight));
    await getDb()
      .update(listItems)
      .set({ createdAt: daysAgo(setup, 1) })
      .where(eq(listItems.id, setup.stretch.id));
    await click(page.getByRole(...named("checkbox", BANK)));
    await expect(
      page
        .getByRole(...named("region", HOME_COPY.tasksHeading))
        .getByRole(...named("button", LISTS_COPY.undo)),
    ).toBeVisible();
    await expect(health(page)).toHaveAttribute("value", "100");
    await openLog(page);
    await expect(
      page
        .getByRole("row")
        .filter({ hasText: ACTIVITY_LOG_COPY.attacked(INK_IMP.name) }),
    ).toHaveCount(0);
  });

  test("Fleeing can be undone", { tag: "@feedback-recovery" }, async ({
    account,
    page,
    testData: data,
  }) => {
    const setup = await life(account, data);
    await seedHomeFight(account, INK_IMP.id, daysAgo(setup, 2, 1));
    await seedHits(setup, 2);
    await logIn(page, account);
    await expect(hitPoints(page, INK_IMP)).toHaveAttribute("value", "5");
    await click(page.getByRole(...named("button", FIGHTS_COPY.flee)));
    await click(page.getByRole(...named("button", LISTS_COPY.undo)));
    await expect(hitPoints(page, INK_IMP)).toHaveAttribute("value", "5");
  });
});
