// Issues #1443 and #1474, one acceptance test per scenario, through the built site.
import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { recordEvents } from "@/experience/experience-store.ts";
import { badlandsHref } from "@/fights/fight-view.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { SITE_PANEL_COPY } from "@/ui/copy/site.ts";
import { BURNOUT_WISP, DAWDLE_IMP } from "../support/fights-test-kit.ts";
import { questPanel } from "../support/parts/quest-panel/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { containing, named } from "../support/stable/named.ts";
import { click, open } from "../support/stable/playwright.ts";
import {
  checkOffAt,
  taskIdentity,
} from "../support/test-database/check-off-test-kit.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";
import { seedFight } from "../support/test-database/fight-test-kit.ts";
import { daysAgo, type Life, life, STRETCH } from "./home-fight-test-kit.ts";
import { QUEST, thesis } from "./quest-fight-test-kit.ts";

const REACHABLE: readonly string[] = [
  DAWDLE_IMP.name,
  BURNOUT_WISP.name,
  "Clutter Gnome",
];
const EXTRA_ADDITIONS = 44;
const ADDITIONS_WHEN_DEFEATED = 48;
const MORNING = 8;
const SPECTRE_CIRCLE = 6;
const FIRST_SLAYING = 5;
const SECOND_SLAYING = 3;
const SLAYING_DAYS = [FIRST_SLAYING, SECOND_SLAYING] as const;
const IMP_HP = 7;
const WISP_HP = 10;
const WISP_DAYS = 3;
const EXPIRED_FIGHT_AGE = 4;
const MISSES_BEFORE_FIGHT = 17;
const MISSES_TO_DEFEAT = 34;
const PHONE = { width: 390, height: 844 };

async function prepare(
  account: User,
  data: TestData,
  defeated = false,
): Promise<Life> {
  const setup = await life(account, data);
  const { quest, timeZone } = setup;
  let additions = EXTRA_ADDITIONS;
  let misses = MISSES_BEFORE_FIGHT;
  if (defeated) {
    misses = MISSES_TO_DEFEAT;
    additions = ADDITIONS_WHEN_DEFEATED;
  }
  await seedFight(account, DAWDLE_IMP.id, daysAgo(setup, misses + 2), {
    result: {
      outcome: "fled",
      endedAt: daysAgo(setup, 2),
      hits: [],
      damage: Array.from({ length: misses }, (_, index) => ({
        at: daysAgo(setup, misses + 1 - index),
        quest: { id: quest.id, name: quest.name },
        cadence: "daily",
        tasks: [STRETCH],
      })),
    },
  });
  if (!defeated) {
    const completed = await data.task(quest, "Completed task");
    await checkOffAt(account, quest, taskIdentity(completed), {
      at: daysAgo(setup, 1, MORNING),
      timeZone,
    });
  }
  await getDb().transaction((tx) =>
    recordEvents(
      tx,
      { user: account.id, questId: quest.id },
      "adding",
      Array.from({ length: additions }, () => crypto.randomUUID()),
    ),
  );
  return setup;
}

function withinReach(page: Page): Locator {
  return page.getByRole(...named("region", FIGHTS_COPY.withinReach));
}

function choose(page: Page, monster: string): Locator {
  return withinReach(page).getByRole(
    ...named("button", FIGHTS_COPY.fightMonster(monster)),
  );
}

function fightButtons(page: Page): Locator {
  return withinReach(page).getByRole(...named("button", containing("Fight ")));
}

test.describe("use_case_home_streaks", () => {
  test("on Home, the ribbon links to the Badlands and shows no Fight card before the first fight", {
    tag: "@discoverability",
  }, async ({ account, page, testData }) => {
    await life(account, testData);
    await logIn(page, account);
    const link = page
      .getByRole(...named("navigation", SITE_PANEL_COPY.placesLabel))
      .getByRole(...named("link", FIGHTS_COPY.badlands));
    await expect(link).toHaveAttribute("href", badlandsHref());
    await expect(
      page.getByRole(...named("heading", FIGHTS_COPY.heading)),
    ).toHaveCount(0);
    await expect(
      page.getByText(FIGHTS_COPY.choose, { exact: true }),
    ).toHaveCount(0);
  });
});

test.describe("use_case_home_fight", () => {
  test("after a fight, Home shows its result with a way to fight again", {
    tag: "@feedback-recovery",
  }, async ({ account, page, testData }) => {
    await prepare(account, testData);
    await logIn(page, account);
    const card = page.getByRole(...named("region", DAWDLE_IMP.name));
    await expect(
      card.getByText(FIGHTS_COPY.outcome.fled, { exact: true }),
    ).toBeVisible();
    await expect(
      card.getByText(FIGHTS_COPY.result("fled", DAWDLE_IMP.name, false)),
    ).toBeVisible();
    await click(card.getByRole(...named("link", FIGHTS_COPY.choose)));
    await expect(withinReach(page)).toBeVisible();
  });

  test("the Fight card appears on Home during a Home fight", {
    tag: "@product-outcome",
  }, async ({ account, page, testData }) => {
    const setup = await prepare(account, testData);
    await seedFight(account, DAWDLE_IMP.id, daysAgo(setup, 0, 1));
    await logIn(page, account);
    await expect(
      page.getByText(FIGHTS_COPY.hitPointsLeft(IMP_HP, IMP_HP)),
    ).toBeVisible();
    await expect(
      page.getByText("Tonight: Stretch not done yet, so −3 health at midnight"),
    ).toBeVisible();
    await expect(
      page.getByRole(...named("button", FIGHTS_COPY.flee)),
    ).toBeEnabled();
  });

  test("the Badlands lists the monsters within reach and farther out", {
    tag: "@discoverability",
  }, async ({ account, page, testData }) => {
    await prepare(account, testData);
    await logIn(page, account, badlandsHref());
    await expect(fightButtons(page)).toHaveCount(REACHABLE.length);
    await Promise.all(
      REACHABLE.map(async (monster) => {
        await expect(choose(page, monster)).toBeEnabled();
      }),
    );
    const farther = page.getByRole(...named("region", FIGHTS_COPY.fartherOut));
    const spectre = farther
      .getByRole("listitem")
      .filter({ hasText: "Someday Spectre" });
    await expect(
      spectre.getByText(FIGHTS_COPY.circle(SPECTRE_CIRCLE)),
    ).toBeVisible();
  });

  test("the Badlands credits the monster art", {
    tag: "@discoverability",
  }, async ({ account, page, testData }) => {
    await prepare(account, testData);
    await logIn(page, account, badlandsHref());
    await expect(
      page.getByText(
        "Monster art by Lorc, Cathelineau and Delapouite, from game-icons.net, CC BY 3.0",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole(...named("link", FIGHTS_COPY.artLicense)),
    ).toHaveAttribute("href", "/licenses/monster-art.txt");
  });

  test("starting a Home fight from the Badlands", {
    tag: "@keyboard-focus",
  }, async ({ account, page, testData }) => {
    await prepare(account, testData);
    await logIn(page, account, badlandsHref());
    await click(choose(page, DAWDLE_IMP.name));
    const currentFight = page.getByRole(
      ...named("link", FIGHTS_COPY.fightOnHome),
    );
    await expect(currentFight).toBeFocused();
    await expect(
      page.getByRole(...named("meter", FIGHTS_COPY.meter(DAWDLE_IMP.name))),
    ).toHaveCount(0);
    await expect(
      page.getByRole(...named("button", FIGHTS_COPY.flee)),
    ).toHaveCount(0);
    await expect(fightButtons(page)).toHaveCount(0);
    await expect(
      withinReach(page).getByRole(...named("heading", DAWDLE_IMP.name)),
    ).toBeVisible();
    await click(currentFight);
    await expect(
      page
        .getByRole(...named("region", HEALTH_COPY.heading))
        .getByText(FIGHTS_COPY.hitPointsLeft(IMP_HP, IMP_HP)),
    ).toBeVisible();
  });

  test("an expired Home fight shows its result and frees the user to fight again", {
    tag: "@feedback-recovery",
  }, async ({ account, page, testData }) => {
    const setup = await life(account, testData);
    await seedFight(
      account,
      BURNOUT_WISP.id,
      daysAgo(setup, EXPIRED_FIGHT_AGE, 1),
      {
        deadline: daysAgo(setup, EXPIRED_FIGHT_AGE - WISP_DAYS, 1),
      },
    );
    await logIn(page, account);
    await expect(
      page.getByText(FIGHTS_COPY.expired(BURNOUT_WISP.name)),
    ).toBeVisible();
    await open(page, "/activity-log");
    await expect(
      page.getByRole(
        ...named(
          "row",
          containing(`${BURNOUT_WISP.name}${ACTIVITY_LOG_COPY.escaped}`),
        ),
      ),
    ).toBeVisible();
    await open(page, badlandsHref());
    await expect(
      page.getByText(FIGHTS_COPY.expired(BURNOUT_WISP.name)),
    ).toBeVisible();
    await click(choose(page, DAWDLE_IMP.name));
    await click(page.getByRole(...named("link", FIGHTS_COPY.fightOnHome)));
    await expect(
      page.getByText(FIGHTS_COPY.hitPointsLeft(IMP_HP, IMP_HP)),
    ).toBeVisible();
  });

  test("the Badlands says why a fight can't start", {
    tag: "@feedback-recovery",
  }, async ({ account, page, testData }) => {
    await prepare(account, testData, true);
    await logIn(page, account, badlandsHref());
    await expect(page.getByText(FIGHTS_COPY.noHealth)).toBeVisible();
    await expect(fightButtons(page)).toHaveCount(0);
  });
});

test.describe("use_case_bestiary", () => {
  test("a tile shows how many times the user has slain a monster", {
    tag: "@product-outcome",
  }, async ({ account, page, testData }) => {
    const setup = await prepare(account, testData);
    await Promise.all(
      SLAYING_DAYS.map((day) =>
        seedFight(account, DAWDLE_IMP.id, daysAgo(setup, day), {
          result: {
            outcome: "slaying",
            endedAt: daysAgo(setup, day, MORNING),
            hits: [],
            damage: [],
          },
        }),
      ),
    );
    await logIn(page, account, badlandsHref());
    const imp = withinReach(page)
      .getByRole("listitem")
      .filter({
        has: page.getByRole(...named("heading", DAWDLE_IMP.name)),
      });
    await expect(imp.getByText("Slain 2", { exact: true })).toBeVisible();
  });
});

test.describe("use_case_flee", () => {
  test("fleeing on Home makes another fight available in the Badlands", {
    tag: "@feedback-recovery",
  }, async ({ account, page, testData }) => {
    const setup = await prepare(account, testData);
    await seedFight(account, DAWDLE_IMP.id, daysAgo(setup, 0, 1));
    await logIn(page, account, badlandsHref());
    await click(page.getByRole(...named("link", FIGHTS_COPY.fightOnHome)));
    await click(page.getByRole(...named("button", FIGHTS_COPY.flee)));
    await click(page.getByRole(...named("link", FIGHTS_COPY.badlands)));
    await Promise.all(
      REACHABLE.map(async (monster) => {
        await expect(choose(page, monster)).toBeEnabled();
      }),
    );
    await expect(fightButtons(page)).toHaveCount(REACHABLE.length);
  });
});

test.describe("use_case_quest_fight", () => {
  test.use({ viewport: PHONE });

  test("starting a quest fight from the quest panel", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, otherAccount, page, testData }) => {
    await prepare(account, testData);
    const { quest } = await thesis(account, otherAccount, testData);
    const questHref = `/quests/${quest.id}`;
    await logIn(page, account, questHref);
    await questPanel.open(page);
    await click(page.getByRole(...named("link", FIGHTS_COPY.choose)));
    await expect(page).toHaveURL(`/badlands?quest=${quest.id}`);
    await expect(
      page.getByRole(...named("link", FIGHTS_COPY.back(QUEST))),
    ).toHaveAttribute("href", questHref);
    await expect(
      withinReach(page).getByText(FIGHTS_COPY.timeLimit(WISP_DAYS)),
    ).toBeVisible();
    await click(choose(page, BURNOUT_WISP.name));
    await expect(page).toHaveURL(`${questHref}?panel=fight`);
    await expect(page.getByText("3 days left")).toBeVisible();
    await expect(
      page.getByText(FIGHTS_COPY.hitPointsLeft(WISP_HP, WISP_HP)),
    ).toBeVisible();
    await questPanel.close(page);
    await open(page, badlandsHref(quest.id));
    await expect(page.getByText("3 days left")).toBeVisible();
    await expect(
      page.getByRole(...named("meter", FIGHTS_COPY.meter(BURNOUT_WISP.name))),
    ).toHaveCount(0);
    await click(
      page.getByRole(...named("link", FIGHTS_COPY.fightInQuest(QUEST))),
    );
    await expect(page).toHaveURL(`${questHref}?panel=fight`);
    await expect(
      page.getByText(FIGHTS_COPY.hitPointsLeft(WISP_HP, WISP_HP)),
    ).toBeVisible();
  });
});
