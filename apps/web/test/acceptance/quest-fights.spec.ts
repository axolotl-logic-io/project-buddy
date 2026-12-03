// Issue #1387, one acceptance test per scenario through the built site.
import { expect, type Locator, type Page } from "@playwright/test";
import { and, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db/client.ts";
import { fightRecords } from "@/db/tables/fights.ts";
import { badlandsHref } from "@/fights/fight-view.ts";
import type { Monster } from "@/fights/monsters.ts";
import { HOME_PATH } from "@/routes.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { QUEST_STATUS_COPY } from "@/ui/copy/quest-status.ts";
import { CANDLE_MOTH, INK_IMP } from "../support/fights-test-kit.ts";
import { questPanel } from "../support/parts/quest-panel/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { containing, named } from "../support/stable/named.ts";
import { click, open, revisit } from "../support/stable/playwright.ts";
import { checkOffAt } from "../support/test-database/check-off-test-kit.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";
import { seedFight } from "../support/test-database/fight-test-kit.ts";

import {
  checkOff,
  daysAgo,
  fighting,
  openThesis,
  QUEST,
  seedThesisHits,
  TASK,
  type Thesis,
  thesis,
} from "./quest-fight-test-kit.ts";

const PHONE = { width: 390, height: 844 };
const MORNING_HOUR = 8;
const NEAR_SLAYING = 9;
const WOUND_DAYS = 16;

function meter(page: Page, monster: Monster): Locator {
  return page.getByRole(...named("meter", FIGHTS_COPY.meter(monster.name)));
}

function health(page: Page): Locator {
  return page.getByRole(...named("meter", HEALTH_COPY.health));
}

async function openLog(page: Page): Promise<void> {
  await click(page.getByRole(...named("link", HEALTH_COPY.logLink)));
}

async function expectSharedSlayingInActivityLogs(
  viewers: readonly Page[],
): Promise<void> {
  await Promise.all(
    viewers.map(async (viewer) => {
      await openLog(viewer);
      const slaying = viewer
        .getByRole("row")
        .filter({ hasText: ACTIVITY_LOG_COPY.slain });
      await expect(slaying).toContainText(CANDLE_MOTH.name);
      await expect(slaying.getByRole(...named("link", QUEST))).toBeVisible();
      await expect(slaying.getByRole(...named("cell", "+10"))).toBeVisible();
    }),
  );
}

async function nearDefeat(setup: Thesis, data: TestData): Promise<void> {
  const { member, quest, timeZone } = setup;
  await seedFight(member, CANDLE_MOTH.id, daysAgo(setup, WOUND_DAYS + 2), {
    result: {
      outcome: "fled",
      endedAt: daysAgo(setup, 2),
      hits: [],
      damage: Array.from({ length: WOUND_DAYS }, (_, index) => ({
        at: daysAgo(setup, WOUND_DAYS + 1 - index),
        quest: { id: quest.id, name: quest.name },
        tasks: [TASK],
        cadence: "daily",
      })),
    },
  });
  const repairs = await Promise.all(
    ["Send the draft", "File the notes"].map((text) => data.task(quest, text)),
  );
  await Promise.all(
    repairs.map(async (task, index) => {
      if (task.taskNumber === null) {
        throw new Error("The one-off task needs a task number");
      }
      await checkOffAt(
        member,
        quest,
        { id: task.id, number: task.taskNumber },
        {
          at: daysAgo(setup, 2, index + 1),
          timeZone,
        },
      );
    }),
  );
}

test.describe("use_case_quest_fight", () => {
  test.use({ viewport: PHONE });

  test("starting a quest fight from the quest panel", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, newDevice, testData }) => {
    const setup = await thesis(account, otherAccount, testData);
    const member = await (await newDevice({ viewport: PHONE })).newPage();
    await openThesis(member, otherAccount, setup);
    await questPanel.open(member);
    await expect(
      member.getByRole(...named("link", FIGHTS_COPY.choose)),
    ).toBeVisible();
    await openThesis(page, account, setup);
    await questPanel.open(page);
    await click(page.getByRole(...named("link", FIGHTS_COPY.choose)));
    await click(
      page.getByRole(
        ...named("button", FIGHTS_COPY.fightMonster(CANDLE_MOTH.name)),
      ),
    );
    await expect(page).toHaveURL(`/quests/${setup.quest.id}?panel=fight`);
    await expect(meter(page, CANDLE_MOTH)).toHaveAttribute("value", "10");
    await expect(meter(page, CANDLE_MOTH)).toHaveAttribute("max", "10");
    await revisit(member, "reload");
    await questPanel.open(member);
    await expect(meter(member, CANDLE_MOTH)).toHaveAttribute("value", "10");
  });

  test("members' check-offs hit the same monster", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, newDevice, testData }) => {
    const setup = await thesis(account, otherAccount, testData);
    await fighting(setup);
    await openThesis(page, account, setup);
    await questPanel.open(page);
    await expect(meter(page, CANDLE_MOTH)).toHaveAttribute("value", "10");
    const member = await (await newDevice({ viewport: PHONE })).newPage();
    await openThesis(member, otherAccount, setup);
    await click(checkOff(member));
    await questPanel.open(member);
    await expect(meter(member, CANDLE_MOTH)).toHaveAttribute("value", "9");
    await revisit(page, "reload");
    await questPanel.open(page);
    await expect(meter(page, CANDLE_MOTH)).toHaveAttribute("value", "9");
  });

  test("a missed day damages everyone in the fight", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, newDevice, testData }) => {
    const setup = await thesis(account, otherAccount, testData);
    await fighting(setup, 1);
    const member = await (await newDevice({ viewport: PHONE })).newPage();
    await logIn(page, account);
    await logIn(member, otherAccount);
    await expect(health(page)).toHaveAttribute("value", "94");
    await expect(health(member)).toHaveAttribute("value", "94");
  });

  test("a task in two fights hits both monsters", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, testData }) => {
    const setup = await thesis(account, otherAccount, testData);
    await fighting(setup);
    await seedFight(account, INK_IMP.id, daysAgo(setup, 0, 1));
    await openThesis(page, account, setup);
    await click(checkOff(page));
    await questPanel.open(page);
    await expect(meter(page, CANDLE_MOTH)).toHaveAttribute("value", "9");
    await questPanel.close(page);
    await open(page, HOME_PATH);
    await expect(meter(page, INK_IMP)).toHaveAttribute("value", "6");
  });

  test("a task in two fights takes damage from both", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, testData }) => {
    const setup = await thesis(account, otherAccount, testData);
    await fighting(setup, 1);
    await seedFight(account, INK_IMP.id, daysAgo(setup, 1, 1));
    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", "91");
  });

  test("slaying together", { tag: "@product-outcome" }, async ({
    account,
    otherAccount,
    page,
    newDevice,
    testData,
  }) => {
    const setup = await thesis(account, otherAccount, testData);
    await fighting(setup, NEAR_SLAYING);
    await seedThesisHits(setup, NEAR_SLAYING);
    await openThesis(page, otherAccount, setup);
    await click(checkOff(page));
    await questPanel.open(page);
    await expect(
      page.getByRole(...named("link", FIGHTS_COPY.choose)),
    ).toBeVisible();
    const owner = await (await newDevice({ viewport: PHONE })).newPage();
    await logIn(owner, account);
    await questPanel.close(page);
    await open(page, HOME_PATH);
    await expectSharedSlayingInActivityLogs([page, owner]);
  });

  test("a defeated member is out of the fight", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, newDevice, testData }) => {
    const setup = await thesis(account, otherAccount, testData);
    await nearDefeat(setup, testData);
    await fighting(setup, 1);
    await logIn(page, otherAccount);
    await expect(health(page)).toHaveAttribute("value", "0");
    await openLog(page);
    await expect(
      page.getByRole(...named("row", containing("Candle Moth defeated you"))),
    ).toBeVisible();
    const owner = await (await newDevice({ viewport: PHONE })).newPage();
    await openThesis(owner, account, setup);
    await questPanel.open(owner);
    await expect(meter(owner, CANDLE_MOTH)).toHaveAttribute("value", "10");
    await expect(
      owner.getByRole(...named("button", FIGHTS_COPY.flee)),
    ).toBeVisible();
  });

  test("abandoning the quest ends its fight", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, testData }) => {
    const setup = await thesis(account, otherAccount, testData);
    await fighting(setup, 1);
    // Backdate closure within yesterday after using Abandon. Reading today
    // then crosses a real quest midnight with a missed period.
    await openThesis(page, account, setup);
    await questPanel.open(page);
    await click(page.getByRole(...named("button", QUEST_STATUS_COPY.abandon)));
    await expect(
      page.getByText(QUEST_STATUS_COPY.saved.abandoned),
    ).toBeVisible();
    const closed = await getDb()
      .update(fightRecords)
      .set({ closedAt: daysAgo(setup, 1, MORNING_HOUR) })
      .where(
        and(
          eq(fightRecords.questId, setup.quest.id),
          isNotNull(fightRecords.closedAt),
        ),
      )
      .returning({ id: fightRecords.id });
    expect(closed).toHaveLength(1);
    await click(page.getByRole(...named("button", QUEST_STATUS_COPY.restore)));
    await expect(
      page.getByRole(...named("link", FIGHTS_COPY.choose)),
    ).toBeVisible();
    await questPanel.close(page);
    await open(page, HOME_PATH);
    await expect(health(page)).toHaveAttribute("value", "100");
    await openLog(page);
    const fled = page
      .getByRole("row")
      .filter({ hasText: ACTIVITY_LOG_COPY.fled });
    await expect(fled).toContainText(CANDLE_MOTH.name);
    await expect(fled.getByRole(...named("link", QUEST))).toBeVisible();
  });

  test("quest fights appear in the Badlands", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, testData }) => {
    const setup = await thesis(account, otherAccount, testData);
    await fighting(setup);
    await logIn(page, account);
    await open(page, badlandsHref());
    const fights = page.getByRole(...named("list", FIGHTS_COPY.questFights));
    await expect(fights.getByRole(...named("link", QUEST))).toHaveAttribute(
      "href",
      `/quests/${setup.quest.id}`,
    );
    await expect(fights.getByRole("listitem")).toContainText(
      FIGHTS_COPY.questSummary(CANDLE_MOTH.name, 10, 10),
    );
  });
});
