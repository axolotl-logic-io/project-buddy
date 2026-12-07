// Each test follows one scenario from issue #1444.
import { expect, type Locator, type Page } from "@playwright/test";
import { saveUserName, type User } from "@/accounts/users-store.ts";
import { badlandsHref } from "@/fights/fight-view.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { BURNOUT_WISP, SNOOZE_IMP } from "../support/fights-test-kit.ts";
import { questPanel } from "../support/parts/quest-panel/playwright.ts";
import { sitePanel } from "../support/parts/site-panel/playwright.ts";
import { test as base } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
import { named } from "../support/stable/named.ts";
import { click, open } from "../support/stable/playwright.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";
import { seedFight } from "../support/test-database/fight-test-kit.ts";
import { testUser } from "../support/test-database/user-test-kit.ts";
import { life } from "./badlands-fight-test-kit.ts";
import {
  checkOff,
  daysAgo,
  openThesis,
  QUEST,
  seedErrandHits,
  type Thesis,
  thesis,
} from "./quest-fight-test-kit.ts";

const PHONE = { width: 390, height: 844 };
const FULL_HEALTH = "100";
const MISSED_DAY_HEALTH = "97";
const BITE_HEALTH = "98";
const NEAR_SLAYING: number = BURNOUT_WISP.hitPoints - 1;

const test = base.extend<{ readonly shared: Thesis }>({
  shared: async (
    {
      account,
      otherAccount,
      testData,
    }: {
      readonly account: User;
      readonly otherAccount: User;
      readonly testData: TestData;
    },
    use: (setup: Thesis) => Promise<void>,
  ): Promise<void> => {
    await saveUserName(otherAccount.id, "Sam");
    const setup = await thesis(account, otherAccount, testData);
    await life(account, testData);
    await use(setup);
  },
});

function mothFight(
  shared: Thesis,
  {
    days = 0,
    both = false,
  }: { readonly days?: number; readonly both?: boolean } = {},
): ReturnType<typeof seedFight> {
  const members: User[] = [];
  if (both === true) {
    members.push(shared.owner);
  }
  return seedFight(shared.member, BURNOUT_WISP.id, daysAgo(shared, days, 1), {
    quest: shared.quest.id,
    members,
  });
}

function health(page: Page): Locator {
  return page.getByRole(...named("meter", HEALTH_COPY.health));
}

function wisp(page: Page): Locator {
  return page.getByRole(...named("meter", FIGHTS_COPY.meter(BURNOUT_WISP)));
}

async function slaying(page: Page): Promise<Locator> {
  await open(page, "/");
  const panel = await sitePanel.open(page);
  await click(panel.getByRole(...named("link", HEALTH_COPY.logLink)));
  return page.getByRole("row").filter({ hasText: ACTIVITY_LOG_COPY.slain });
}

test.describe("use_case_join_fight", () => {
  test.use({ viewport: PHONE });

  test("a user in a Badlands fight can't start or join another", {
    tag: "@feedback-recovery",
  }, async ({ shared, account, page }) => {
    await mothFight(shared);
    await seedFight(account, SNOOZE_IMP.id, daysAgo(shared, 0, 1));
    await openThesis(page, account, shared);
    await questPanel.open(page);
    await questPanel.show(page, "fight");
    await expect(
      page.getByRole(...named("button", FIGHTS_COPY.join)),
    ).toBeDisabled();
    await expect(
      page.getByText(
        "You’re fighting the Snooze Imp on Home. Flee from it to join.",
      ),
    ).toBeVisible();
  });

  test("joining a quest fight from the Badlands", async ({
    shared,
    account,
    page,
  }) => {
    await mothFight(shared);
    await logIn(page, account, badlandsHref());
    await click(
      page.getByRole(
        ...named("button", FIGHTS_COPY.joinMonster(BURNOUT_WISP.name)),
      ),
    );
    const currentFight = page.getByRole(
      ...named("link", FIGHTS_COPY.fightInQuest(QUEST)),
    );
    await expect(currentFight).toBeFocused();
    await expect(
      page.getByRole(...named("list", FIGHTS_COPY.questFights)),
    ).toHaveCount(0);
    await open(page, "/");
    await expect(wisp(page)).toBeVisible();
    await expect(page.getByText("Quest fight · Thesis")).toBeVisible();
    await expect(
      page
        .getByRole(...named("region", BURNOUT_WISP.name))
        .getByRole(...named("link", QUEST)),
    ).toHaveAttribute("href", `/quests/${shared.quest.id}`);
    await expect(page.getByText("Fighting: you and Sam")).toBeVisible();
  });

  test("only fighters take damage", async ({
    shared,
    account,
    page,
    newDevice,
  }) => {
    await mothFight(shared, { days: 1 });
    const sam = await (await newDevice()).newPage();
    await logIn(sam, shared.member);
    await logIn(page, account);
    await expect(health(sam)).toHaveAttribute("value", BITE_HEALTH);
    await expect(health(page)).toHaveAttribute("value", FULL_HEALTH);
  });

  test("only fighters' check-offs hit", async ({ shared, account, page }) => {
    await mothFight(shared);
    await openThesis(page, account, shared);
    await click(checkOff(page));
    await questPanel.open(page);
    await questPanel.show(page, "fight");
    await expect(wisp(page)).toHaveAttribute("max", "6");
    await expect(wisp(page)).toHaveAttribute("value", "6");
  });

  test("a quest fight counts only its quest's tasks", async ({
    shared,
    account,
    page,
  }) => {
    await seedFight(shared.member, SNOOZE_IMP.id, daysAgo(shared, 1, 1), {
      quest: shared.quest.id,
      members: [shared.owner],
    });
    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", MISSED_DAY_HEALTH);
  });

  test("fleeing leaves the fight to the others", async ({
    shared,
    account,
    page,
    newDevice,
  }) => {
    await mothFight(shared, { both: true });
    await logIn(page, account);
    await click(page.getByRole(...named("button", FIGHTS_COPY.flee)));
    await expect(wisp(page)).toHaveCount(0);
    const sam = await (await newDevice()).newPage();
    await logIn(sam, shared.member);
    await expect(wisp(sam)).toBeVisible();
    await expect(sam.getByText("Fighting: you", { exact: true })).toBeVisible();
  });

  test("the last fighter's flee ends the fight", async ({ shared, page }) => {
    await mothFight(shared);
    await openThesis(page, shared.member, shared);
    await questPanel.open(page);
    await questPanel.show(page, "fight");
    await click(page.getByRole(...named("button", FIGHTS_COPY.flee)));
    await expect(wisp(page)).toHaveCount(0);
    await expect(
      page.getByRole(...named("link", FIGHTS_COPY.choose)),
    ).toBeVisible();
  });

  test("slaying rewards only the fighters", async ({
    shared,
    page,
    newDevice,
    testData,
  }) => {
    const thirdMember = await testUser();
    await addMember(shared.owner, shared.quest.id, thirdMember);
    await mothFight(shared, { both: true });
    await seedErrandHits(shared, testData, NEAR_SLAYING);
    await openThesis(page, shared.member, shared);
    await questPanel.open(page);
    await questPanel.show(page, "fight");
    await expect(wisp(page)).toHaveAttribute("value", "1");
    await questPanel.close(page);
    await click(checkOff(page));
    const owner = await (await newDevice()).newPage();
    const bystander = await (await newDevice()).newPage();
    await logIn(owner, shared.owner);
    await logIn(bystander, thirdMember);
    await expect(
      (await slaying(page)).getByRole(...named("cell", "+6")),
    ).toBeVisible();
    await expect(
      (await slaying(owner)).getByRole(...named("cell", "+6")),
    ).toBeVisible();
    await expect(await slaying(bystander)).toHaveCount(0);
  });
});
