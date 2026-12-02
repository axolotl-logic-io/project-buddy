// Issue #1387, one acceptance test per scenario through the built site.
import { expect, type Locator, type Page } from "@playwright/test";
import { and, eq, isNotNull } from "drizzle-orm";
import { saveTimeZone, type User } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { fightRecords } from "@/db/tables/fights.ts";
import { listItems } from "@/db/tables/lists.ts";
import { questMembers } from "@/db/tables/quest-members.ts";
import type { Monster } from "@/fights/monsters.ts";
import { type ListItem, writeListContents } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import type { Quest } from "@/quests/store.ts";
import { HOME_PATH } from "@/routes.ts";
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
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_STATUS_COPY } from "@/ui/copy/quest-status.ts";
import { CANDLE_MOTH, INK_IMP } from "../support/fights-test-kit.ts";
import { questPanel } from "../support/parts/quest-panel/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
import { containing, named } from "../support/stable/named.ts";
import { click, open, revisit } from "../support/stable/playwright.ts";
import { checkOffAt } from "../support/test-database/check-off-test-kit.ts";
import {
  noonZone,
  testDatabaseTime,
} from "../support/test-database/clock-test-kit.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";
import { seedFight } from "../support/test-database/fight-test-kit.ts";

const DAILY: Cadence = "daily";
const PHONE = { width: 390, height: 844 };
const QUEST = "Thesis";
const TASK = "Write 500 words";
const MORNING_HOUR = 8;
const HOUR = 3_600_000;
const NEAR_SLAYING = 9;
const HISTORY_DAYS = 12;
const WOUND_DAYS = 16;

interface Thesis {
  readonly owner: User;
  readonly member: User;
  readonly quest: Quest;
  readonly task: ListItem & { readonly taskNumber: number };
  readonly today: LocalDate;
  readonly timeZone: string;
}

function daysAgo({ today, timeZone }: Thesis, days: number, hour = 0): Date {
  return new Date(
    startOfDate(addDays(today, -days), timeZone).getTime() + hour * HOUR,
  );
}

async function thesis(
  owner: User,
  member: User,
  data: TestData,
): Promise<Thesis> {
  const now = await testDatabaseTime();
  const timeZone = noonZone(now);
  await saveTimeZone(owner.id, timeZone);
  const quest = await data.quest(QUEST);
  const path = (await readLists(owner.id, quest.id)).at(0);
  const task = await data.task(quest, TASK);
  if (path === undefined || task.taskNumber === null) {
    throw new Error("Thesis needs a task in its Tasks list");
  }
  const setup = {
    owner,
    member,
    quest,
    task: { ...task, taskNumber: task.taskNumber },
    today: localDate(now, timeZone),
    timeZone,
  };
  await writeListContents(owner.id, quest.id, path.id, {
    kind: "recurring",
    id: task.id,
    cadence: DAILY,
  });
  await addMember(owner, quest.id, member);
  const began = daysAgo(setup, HISTORY_DAYS);
  await getDb()
    .update(listItems)
    .set({ createdAt: began, recurringSince: began })
    .where(eq(listItems.id, task.id));
  await getDb()
    .update(questMembers)
    .set({ joinedAt: began })
    .where(eq(questMembers.questId, quest.id));
  return setup;
}

function openThesis(page: Page, user: User, { quest }: Thesis): Promise<void> {
  return logIn(page, user, `/quests/${quest.id}`);
}

function meter(page: Page, monster: Monster): Locator {
  return page.getByRole(...named("meter", FIGHTS_COPY.meter(monster.name)));
}

function checkOff(page: Page): Locator {
  const task = page
    .getByRole("listitem")
    .filter({ has: page.getByText(TASK, { exact: true }) });
  return task.getByRole(...named("checkbox", LISTS_COPY.checkOff));
}

function health(page: Page): Locator {
  return page.getByRole(...named("meter", HEALTH_COPY.health));
}

async function openLog(page: Page): Promise<void> {
  await click(page.getByRole(...named("link", HEALTH_COPY.logLink)));
}

async function fighting(setup: Thesis, days = 0): Promise<void> {
  await seedFight(setup.owner, CANDLE_MOTH.id, daysAgo(setup, days, 1), {
    quest: setup.quest.id,
    members: [setup.member],
  });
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
        cadence: DAILY,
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
  test("Starting a quest fight from the quest panel", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, newDevice, testData }) => {
    const setup = await thesis(account, otherAccount, testData);
    const member = await (await newDevice({ viewport: PHONE })).newPage();
    await openThesis(member, otherAccount, setup);
    await questPanel.open(member);
    await expect(
      member.getByRole(...named("button", FIGHTS_COPY.choose)),
    ).toBeVisible();
    await openThesis(page, account, setup);
    await questPanel.open(page);
    await click(page.getByRole(...named("button", FIGHTS_COPY.choose)));
    await click(
      page.getByRole(
        ...named("button", FIGHTS_COPY.fightMonster(CANDLE_MOTH.name)),
      ),
    );
    await expect(meter(page, CANDLE_MOTH)).toHaveAttribute("value", "10");
    await expect(meter(page, CANDLE_MOTH)).toHaveAttribute("max", "10");
    await revisit(member, "reload");
    await questPanel.open(member);
    await expect(meter(member, CANDLE_MOTH)).toHaveAttribute("value", "10");
  });

  test("Members' check-offs hit the same monster", {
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

  test("A missed day damages everyone in the fight", {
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

  test("A task in two fights hits both monsters", {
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

  test("A task in two fights takes damage from both", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, testData }) => {
    const setup = await thesis(account, otherAccount, testData);
    await fighting(setup, 1);
    await seedFight(account, INK_IMP.id, daysAgo(setup, 1, 1));
    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", "91");
  });

  test("Slaying together", { tag: "@product-outcome" }, async ({
    account,
    otherAccount,
    page,
    newDevice,
    testData,
  }) => {
    const setup = await thesis(account, otherAccount, testData);
    await fighting(setup, NEAR_SLAYING);
    await checkOffAt(
      account,
      setup.quest,
      { id: setup.task.id, number: setup.task.taskNumber },
      ...Array.from({ length: NEAR_SLAYING }, (_, index) => ({
        at: daysAgo(setup, NEAR_SLAYING - index, MORNING_HOUR),
        timeZone: setup.timeZone,
        cadence: DAILY,
      })),
    );
    await openThesis(page, otherAccount, setup);
    await click(checkOff(page));
    await questPanel.open(page);
    await expect(
      page.getByRole(...named("button", FIGHTS_COPY.choose)),
    ).toBeVisible();
    const owner = await (await newDevice({ viewport: PHONE })).newPage();
    await logIn(owner, account);
    await questPanel.close(page);
    await open(page, HOME_PATH);
    await Promise.all(
      [page, owner].map(async (viewer) => {
        await openLog(viewer);
        const slaying = viewer
          .getByRole("row")
          .filter({ hasText: ACTIVITY_LOG_COPY.slain });
        await expect(slaying).toContainText(CANDLE_MOTH.name);
        await expect(slaying.getByRole(...named("link", QUEST))).toBeVisible();
        await expect(slaying.getByRole(...named("cell", "+10"))).toBeVisible();
      }),
    );
  });

  test("A defeated member is out of the fight", {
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

  test("Abandoning the quest ends its fight", {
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
      page.getByRole(...named("button", FIGHTS_COPY.choose)),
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

  test("Home lists quest fights", { tag: "@product-outcome" }, async ({
    account,
    otherAccount,
    page,
    testData,
  }) => {
    const setup = await thesis(account, otherAccount, testData);
    await fighting(setup);
    await logIn(page, account);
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
