// Issues #1443 and #1474, one acceptance test per scenario, through the built site.
import { expect, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import type { User } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { recordEvents } from "@/experience/experience-store.ts";
import { badlandsHref } from "@/fights/fight-view.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { SITE_COPY, SITE_PANEL_COPY } from "@/ui/copy/site.ts";
import {
  BURNOUT_WISP,
  fixtureMonster,
  SKELETON,
  SNOOZE_IMP,
} from "../support/fights-test-kit.ts";
import { fightPortrait } from "../support/parts/fight-card/playwright.ts";
import { questPanel } from "../support/parts/quest-panel/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { containing, named } from "../support/stable/named.ts";
import { boxOf, click, open } from "../support/stable/playwright.ts";
import {
  checkOffAt,
  taskIdentity,
} from "../support/test-database/check-off-test-kit.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";
import { seedFight } from "../support/test-database/fight-test-kit.ts";
import {
  daysAgo,
  type Life,
  life,
  seedWounds,
} from "./badlands-fight-test-kit.ts";
import { QUEST, thesis } from "./quest-fight-test-kit.ts";

const EXTRA_ADDITIONS = 44;
const ADDITIONS_WHEN_DEFEATED = 48;
const DEADLINE_LABEL = /\bdays? left\b/u;
const MORNING = 8;
const UNLOCK_LABELS = [
  "Circle 6",
  "Circle 11",
  "Circle 16",
  "Circle 21",
  "Circle 26",
];
const CARD_EDGE_INSET = 4;
const NAME_ROW_CONTENT_HEIGHT = 44;
const ILLUSTRATION_GREEN_MIN = 200;
const PORTRAIT_CORNER_INSET = 8;
const PORTRAIT_BACKGROUND_GREEN_MAX = 145;
const CIRCLE_LABEL = /^Circle \d+$/u;
const HIT_POINTS_LABEL = /^Hit points\b/u;
const FIRST_SLAYING = 24;
const SECOND_SLAYING = 22;
const SLAYING_DAYS = [FIRST_SLAYING, SECOND_SLAYING] as const;
const GHOUL = fixtureMonster("ghoul");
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
  await seedWounds(setup, misses);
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

function monsterGrid(page: Page): Locator {
  return page.getByRole(...named("list", FIGHTS_COPY.monstersLabel));
}

function choose(page: Page, monster: string): Locator {
  return monsterGrid(page).getByRole(
    ...named("button", FIGHTS_COPY.fightMonster(monster)),
  );
}

function fightButtons(page: Page): Locator {
  return monsterGrid(page).getByRole(...named("button", containing("Fight ")));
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

test.describe("use_case_badlands_fight", () => {
  test("after a fight, Home shows its result with a way to fight again", {
    tag: "@feedback-recovery",
  }, async ({ account, page, testData }) => {
    await prepare(account, testData);
    await logIn(page, account);
    const card = page.getByRole(...named("region", SNOOZE_IMP.name));
    await expect(
      card.getByText(FIGHTS_COPY.outcome.fled, { exact: true }),
    ).toBeVisible();
    await expect(
      card.getByText(FIGHTS_COPY.result("fled", SNOOZE_IMP.name, false)),
    ).toBeVisible();
    await click(card.getByRole(...named("link", FIGHTS_COPY.choose)));
    await expect(monsterGrid(page)).toBeVisible();
  });

  test("the Fight card appears on Home during a Badlands fight", async ({
    account,
    page,
    testData,
  }) => {
    const setup = await life(account, testData);
    await seedFight(account, GHOUL.id, daysAgo(setup, 0, 1));
    await logIn(page, account);
    const card = page.getByRole(...named("region", GHOUL.name));
    const [desktopCard, attack] = await Promise.all([
      boxOf(card),
      boxOf(
        card.getByText("Deals 4 damage per missed recurring task", {
          exact: true,
        }),
      ),
    ]);
    expect(
      desktopCard.y + desktopCard.height - attack.y - attack.height,
    ).toBeLessThan(24);

    await page.setViewportSize({ width: 320, height: PHONE.height });
    const screenshot = await card.screenshot({ scale: "css" });
    const {
      data,
      info: { width },
    } = await sharp(screenshot)
      .extractChannel("green")
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(
      data.at(PORTRAIT_CORNER_INSET * width + PORTRAIT_CORNER_INSET),
    ).toBeLessThan(PORTRAIT_BACKGROUND_GREEN_MAX);
    const [name, fightLabel] = await Promise.all([
      boxOf(card.getByRole(...named("heading", GHOUL.name))),
      boxOf(card.getByText(FIGHTS_COPY.heading, { exact: true })),
    ]);
    expect(fightLabel.y).toBeGreaterThanOrEqual(name.y + name.height);
    const [label, meter, count] = await Promise.all([
      boxOf(card.getByText(HIT_POINTS_LABEL)),
      boxOf(card.getByRole(...named("meter", FIGHTS_COPY.meter(GHOUL)))),
      boxOf(card.getByText("9 / 9", { exact: true })),
    ]);
    expect(meter.x).toBeGreaterThan(label.x + label.width);
    expect(count.x).toBeGreaterThan(meter.x + meter.width);
    expect(meter.y).toBeGreaterThanOrEqual(Math.max(label.y, count.y));
    expect(meter.y + meter.height).toBeLessThanOrEqual(
      Math.min(label.y + label.height, count.y + count.height),
    );
    await expect(
      card.getByText("Recurring check-offs", { exact: true }),
    ).toBeVisible();
    await expect(
      card.getByText(ACTIVITY_LOG_COPY.tonight, { exact: true }),
    ).toHaveCount(0);
    const flee = card.getByRole(...named("button", FIGHTS_COPY.flee));
    await expect(flee).toBeEnabled();
    const artwork = fightPortrait(card);
    const [portrait, fleeButton] = await Promise.all([
      boxOf(artwork),
      boxOf(flee),
    ]);
    expect(fleeButton.y).toBe(portrait.y + portrait.height);
    expect(fleeButton.x).toBe(portrait.x);
    expect(fleeButton.width).toBe(portrait.width);
    const border = await flee.evaluate(
      (button) => getComputedStyle(button).borderLeft,
    );
    await expect(artwork).toHaveCSS("border-left", border);
  });

  test("unlocked and locked monsters share a grid, with details only for unlocked monsters", {
    tag: ["@discoverability", "@webkit"],
  }, async ({ account, page, testData }) => {
    await prepare(account, testData);
    await logIn(page, account, badlandsHref());
    await expect(
      page.getByRole(...named("heading", FIGHTS_COPY.monstersLabel)),
    ).toHaveCount(0);
    await expect(fightButtons(page)).toHaveCount(1);
    const cards = monsterGrid(page).getByRole("listitem");
    const skeleton = cards.filter({
      has: page.getByRole(...named("heading", SKELETON.name)),
    });
    const heading = skeleton.getByRole(...named("heading", SKELETON.name));
    const hitPoints = skeleton.getByText(FIGHTS_COPY.hitPointsLabel, {
      exact: true,
    });
    await expect(skeleton.getByText("6", { exact: true })).toBeVisible();
    const weakness = skeleton.getByText(FIGHTS_COPY.weakAgainstLabel, {
      exact: true,
    });
    expect((await boxOf(hitPoints)).y).toBeLessThan((await boxOf(weakness)).y);
    const cardBounds = await boxOf(skeleton);
    const nameBounds = await boxOf(heading);
    const fightButton = choose(page, SKELETON.name);
    const fightBounds = await boxOf(fightButton);
    expect(nameBounds.x + nameBounds.width).toBeLessThanOrEqual(fightBounds.x);
    expect(nameBounds.y + nameBounds.height / 2).toBeCloseTo(
      fightBounds.y + fightBounds.height / 2,
    );
    expect(nameBounds.height).toBeLessThanOrEqual(NAME_ROW_CONTENT_HEIGHT);
    const screenshot = await skeleton.screenshot({ scale: "css" });
    const portrait = await sharp(screenshot)
      .extract({
        left: CARD_EDGE_INSET,
        top: CARD_EDGE_INSET,
        width: Math.floor(cardBounds.width) - 2 * CARD_EDGE_INSET,
        height: Math.floor(nameBounds.y - cardBounds.y) - CARD_EDGE_INSET,
      })
      .toBuffer();
    const {
      channels: [, green],
    } = await sharp(portrait).stats();
    expect(green?.max).toBeGreaterThan(ILLUSTRATION_GREEN_MIN);
    await expect(fightButton).toBeEnabled();
    await expect(skeleton).toContainText(FIGHTS_COPY.weakAgainstLabel);
    await expect(skeleton).toContainText("Any check-off");
    await expect(
      skeleton.getByText(FIGHTS_COPY.attackLabel, { exact: true }),
    ).toBeVisible();
    await expect(
      skeleton.getByText("Deals 7 damage at midnight", { exact: true }),
    ).toBeVisible();
    await expect(cards.getByRole("heading")).toHaveText([
      SKELETON.name,
      ...UNLOCK_LABELS.map(() => FIGHTS_COPY.locked),
    ]);
    const locked = cards.filter({
      has: page.getByRole(...named("heading", FIGHTS_COPY.locked)),
    });
    await expect(locked.getByText(CIRCLE_LABEL)).toHaveText(UNLOCK_LABELS);
    await expect(locked.getByText(FIGHTS_COPY.weakAgainstLabel)).toHaveCount(0);
    await expect(locked.getByRole("button")).toHaveCount(0);
  });

  test("the Badlands credits the monster art", {
    tag: "@discoverability",
  }, async ({ account, page, testData }) => {
    await prepare(account, testData);
    await logIn(page, account, badlandsHref());
    await expect(
      page.getByText("Monster art by Lorc, from game-icons.net, CC BY 3.0"),
    ).toBeVisible();
    await expect(
      page.getByRole(...named("link", FIGHTS_COPY.artLicense)),
    ).toHaveAttribute("href", "/licenses/monster-art.txt");
  });

  test("starting a Badlands fight from the Badlands", {
    tag: "@keyboard-focus",
  }, async ({ account, page, testData }) => {
    await prepare(account, testData);
    await logIn(page, account, badlandsHref());
    await click(choose(page, SKELETON.name));
    const currentFight = page.getByRole(
      ...named("link", FIGHTS_COPY.fightOnHome),
    );
    await expect(currentFight).toBeFocused();
    await expect(
      page.getByText(FIGHTS_COPY.finishFight(SKELETON.name)),
    ).toBeVisible();
    await expect(
      page.getByRole(...named("meter", FIGHTS_COPY.meter(SKELETON))),
    ).toHaveCount(0);
    await expect(
      page.getByRole(...named("button", FIGHTS_COPY.flee)),
    ).toHaveCount(0);
    await expect(fightButtons(page)).toHaveCount(0);
    await expect(
      monsterGrid(page).getByRole(...named("heading", SKELETON.name)),
    ).toBeVisible();
    await click(currentFight);
    await expect(
      page
        .getByRole(...named("region", HEALTH_COPY.heading))
        .getByRole(...named("meter", FIGHTS_COPY.meter(SKELETON))),
    ).toHaveAttribute("value", String(SKELETON.hitPoints));
  });

  test("an expired Badlands fight shows its result and frees the user to fight again", {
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
    await click(choose(page, SKELETON.name));
    await click(page.getByRole(...named("link", FIGHTS_COPY.fightOnHome)));
    await expect(
      page.getByRole(...named("meter", FIGHTS_COPY.meter(SKELETON))),
    ).toHaveAttribute("value", String(SKELETON.hitPoints));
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
  test("a tile shows how many times the user has slain a monster", async ({
    account,
    page,
    testData,
  }) => {
    const setup = await prepare(account, testData);
    await Promise.all(
      SLAYING_DAYS.map((day) =>
        seedFight(account, SKELETON.id, daysAgo(setup, day), {
          slainAt: daysAgo(setup, day, MORNING),
        }),
      ),
    );
    await logIn(page, account, badlandsHref());
    const skeleton = monsterGrid(page)
      .getByRole("listitem")
      .filter({
        has: page.getByRole(...named("heading", SKELETON.name)),
      });
    await expect(skeleton.getByText("Slain 2", { exact: true })).toBeVisible();
  });
});

test.describe("use_case_flee", () => {
  test("fleeing on Home makes another fight available in the Badlands", {
    tag: "@feedback-recovery",
  }, async ({ account, page, testData }) => {
    const setup = await prepare(account, testData);
    await seedFight(account, SNOOZE_IMP.id, daysAgo(setup, 0, 1));
    await logIn(page, account, badlandsHref());
    await click(page.getByRole(...named("link", FIGHTS_COPY.fightOnHome)));
    await click(page.getByRole(...named("button", FIGHTS_COPY.flee)));
    await click(page.getByRole(...named("link", FIGHTS_COPY.badlands)));
    await expect(choose(page, SKELETON.name)).toBeEnabled();
    await expect(fightButtons(page)).toHaveCount(1);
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
    await questPanel.show(page, "fight");
    await click(page.getByRole(...named("link", FIGHTS_COPY.choose)));
    await expect(page).toHaveURL(`/badlands?quest=${quest.id}`);
    await expect(
      page
        .getByRole(...named("navigation", SITE_COPY.breadcrumbs))
        .getByRole(...named("link", QUEST)),
    ).toHaveAttribute("href", questHref);
    await click(choose(page, SKELETON.name));
    await expect(page).toHaveURL(`${questHref}?panel=fight`);
    await expect(page.getByText(DEADLINE_LABEL)).toHaveCount(0);
    await expect(page.getByText("6 / 6", { exact: true })).toBeVisible();
    await questPanel.close(page);
    await open(page, badlandsHref(quest.id));
    await expect(page.getByText(DEADLINE_LABEL)).toHaveCount(0);
    await expect(
      page.getByRole(...named("meter", FIGHTS_COPY.meter(SKELETON))),
    ).toHaveCount(0);
    await click(
      page.getByRole(...named("link", FIGHTS_COPY.fightInQuest(QUEST))),
    );
    await expect(page).toHaveURL(`${questHref}?panel=fight`);
    await expect(page.getByText("6 / 6", { exact: true })).toBeVisible();
  });
});
