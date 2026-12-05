// Issues #1388 and #1447, one acceptance test per scenario, through the built site.
import { expect, type Locator, type Page } from "@playwright/test";
import { getDb } from "@/db/client.ts";
import { circleStart } from "@/experience/experience.ts";
import { recordEvents } from "@/experience/experience-store.ts";
import { badlandsHref } from "@/fights/fight-view.ts";
import { MONSTERS, type Monster } from "@/fights/monsters.ts";
import { HOME_PATH } from "@/routes.ts";
import { addDays, localDate, startOfDate } from "@/streaks/streaks.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { PROFILE_COPY } from "@/ui/copy/profile.ts";
import { BURNOUT_WISP, DAWDLE_IMP } from "../support/fights-test-kit.ts";
import { questPanel } from "../support/parts/quest-panel/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import { click, open } from "../support/stable/playwright.ts";
import { testDatabaseTime } from "../support/test-database/clock-test-kit.ts";
import { seedFight } from "../support/test-database/fight-test-kit.ts";
import {
  daysAgo,
  type Life,
  life,
  seedHits,
  stretchSquare,
} from "./home-fight-test-kit.ts";
import {
  checkOff,
  fighting,
  openThesis,
  QUEST,
  seedThesisHits,
  thesis,
  daysAgo as thesisDaysAgo,
} from "./quest-fight-test-kit.ts";

const PROFILE = "/profile";
const EARLIER_SLAYING_DAYS_AGO = 8;
const CIRCLE = 5;
const PARTIAL_SLAYINGS = 3;
const FULL_SLAYINGS = 12;
const SLAYINGS_BEFORE_LAST_HIT = 9;
const DATE = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

function bestiary(page: Page): Locator {
  return page.getByRole(...named("region", PROFILE_COPY.bestiary));
}

function row(page: Page, monster: string): Locator {
  return bestiary(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole(...named("heading", monster)) });
}

async function seedSlayings(
  setup: Life,
  monster: Monster,
  count: number,
): Promise<void> {
  await Promise.all(
    Array.from({ length: count }, (_, index) => {
      const day = EARLIER_SLAYING_DAYS_AGO + index;
      return seedFight(setup.account, monster.id, daysAgo(setup, day), {
        result: {
          outcome: "slaying",
          endedAt: daysAgo(setup, day, 1),
          hits: [],
          damage: [],
        },
      });
    }),
  );
}

async function seedCircleFive(
  { account, quest }: Life,
  slayingExperience = 0,
): Promise<void> {
  await getDb().transaction((tx) =>
    recordEvents(
      tx,
      { user: account.id, questId: quest.id },
      "adding",
      Array.from({ length: circleStart(CIRCLE) - slayingExperience }, () =>
        crypto.randomUUID(),
      ),
    ),
  );
}

async function expectMastery(
  monsterRow: Locator,
  name: string,
  label: string,
  value: number,
): Promise<void> {
  const meter = monsterRow.getByRole(...named("meter", `${name} mastery`));
  await expect(meter).toBeVisible();
  await expect(meter).toHaveAttribute("min", "0");
  await expect(meter).toHaveAttribute("max", "10");
  await expect(meter).toHaveAttribute("value", String(value));
  await expect(monsterRow.getByText(label, { exact: true })).toBeVisible();
  await expect(
    monsterRow.getByText(`${value} of 10`, { exact: true }),
  ).toBeVisible();
}

test.describe("use_case_bestiary", () => {
  test("counting slain monsters", { tag: "@product-outcome" }, async ({
    account,
    page,
  }) => {
    const today = localDate(await testDatabaseTime(), "UTC");
    await Promise.all(
      [DAWDLE_IMP, DAWDLE_IMP, DAWDLE_IMP, BURNOUT_WISP].map((monster, index) =>
        seedFight(
          account,
          monster.id,
          startOfDate(addDays(today, -2 * (index + 1)), "UTC"),
          {
            result: {
              outcome: "slaying",
              endedAt: startOfDate(addDays(today, -2 * index - 1), "UTC"),
              hits: [],
              damage: [],
            },
          },
        ),
      ),
    );
    await logIn(page, account, PROFILE);
    const card = bestiary(page);
    await expect(
      card.getByText("4 monsters slain", { exact: true }),
    ).toBeVisible();
    await expect(card.getByRole("heading", { level: 3 })).toHaveText(
      MONSTERS.map(({ name }) => name),
    );
    const imp = row(page, DAWDLE_IMP.name);
    await expect(imp.getByText("Slain 3 times", { exact: true })).toBeVisible();
    await expect(imp.getByText(HOME_COPY.heading)).toBeVisible();
    await expect(imp.getByText(DAWDLE_IMP.line)).toBeVisible();
    await expect(
      imp.getByText(FIGHTS_COPY.attack(DAWDLE_IMP.attack)),
    ).toBeVisible();
    await expect(
      imp.getByText(FIGHTS_COPY.hitPoints(DAWDLE_IMP.hitPoints)),
    ).toBeVisible();
    await expect(
      row(page, BURNOUT_WISP.name).getByText("Slain once", { exact: true }),
    ).toBeVisible();
    const gnome = row(page, "Clutter Gnome");
    await expect(
      gnome.getByText("Not yet slain", { exact: true }),
    ).toBeVisible();
  });

  test("the latest slaying shows where it happened", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, testData }) => {
    const setup = await thesis(account, otherAccount, testData);
    await seedFight(
      account,
      DAWDLE_IMP.id,
      thesisDaysAgo(setup, EARLIER_SLAYING_DAYS_AGO + 1),
      {
        result: {
          outcome: "slaying",
          endedAt: thesisDaysAgo(setup, EARLIER_SLAYING_DAYS_AGO),
          hits: [],
          damage: [],
        },
      },
    );
    const previousHits = DAWDLE_IMP.hitPoints - 1;
    await fighting(setup, previousHits, DAWDLE_IMP);
    await seedThesisHits(setup, previousHits);
    await openThesis(page, account, setup);
    await click(checkOff(page));
    await questPanel.open(page, { docked: true });
    await expect(
      page.getByRole(...named("link", FIGHTS_COPY.choose)),
    ).toBeVisible();
    await open(page, PROFILE);
    const imp = row(page, DAWDLE_IMP.name);
    await expect(imp.getByText("Slain 2 times", { exact: true })).toBeVisible();
    await expect(
      imp.getByText(DATE.format(new Date(setup.today)), { exact: true }),
    ).toBeVisible();
    await expect(imp.getByRole(...named("link", QUEST))).toHaveAttribute(
      "href",
      `/quests/${setup.quest.id}`,
    );
  });

  test("a shared slaying counts for each member", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, newDevice, testData }) => {
    const setup = await thesis(account, otherAccount, testData);
    const previousHits = BURNOUT_WISP.hitPoints - 1;
    await fighting(setup, previousHits);
    await seedThesisHits(setup, previousHits);
    await openThesis(page, otherAccount, setup);
    await click(checkOff(page));
    await questPanel.open(page, { docked: true });
    await expect(
      page.getByRole(...named("link", FIGHTS_COPY.choose)),
    ).toBeVisible();
    await open(page, PROFILE);
    await expect(
      row(page, BURNOUT_WISP.name).getByText("Slain once", { exact: true }),
    ).toBeVisible();
    const owner = await (await newDevice()).newPage();
    await logIn(owner, account, PROFILE);
    await expect(
      row(owner, BURNOUT_WISP.name).getByText("Slain once", { exact: true }),
    ).toBeVisible();
  });

  test("a taken-back slaying leaves the count", {
    tag: "@product-outcome",
  }, async ({ account, page, testData }) => {
    const setup = await life(account, testData);
    await seedFight(
      account,
      DAWDLE_IMP.id,
      daysAgo(setup, DAWDLE_IMP.hitPoints - 1, 1),
    );
    await seedHits(setup, DAWDLE_IMP.hitPoints, true);
    await logIn(page, account, PROFILE);
    await expect(
      row(page, DAWDLE_IMP.name).getByText("Slain once", { exact: true }),
    ).toBeVisible();
    await open(page, HOME_PATH);
    await click(stretchSquare(page, setup));
    await expect(
      page.getByRole(...named("meter", FIGHTS_COPY.meter(DAWDLE_IMP.name))),
    ).toBeVisible();
    await open(page, PROFILE);
    await expect(
      row(page, DAWDLE_IMP.name).getByText("Not yet slain", { exact: true }),
    ).toBeVisible();
    await expect(
      bestiary(page).getByText("0 monsters slain", { exact: true }),
    ).toBeVisible();
  });

  test("no slayings yet", { tag: "@product-outcome" }, async ({
    account,
    page,
  }) => {
    await logIn(page, account, PROFILE);
    const card = bestiary(page);
    await expect(
      card.getByText("0 monsters slain", { exact: true }),
    ).toBeVisible();
    await expect(
      card.getByText("To start a fight, go to Badlands and choose Fight."),
    ).toBeVisible();
    await expect(
      card.getByRole(...named("link", FIGHTS_COPY.badlands)),
    ).toHaveAttribute("href", badlandsHref());
    await expect(
      row(page, "Clutter Gnome").getByText("Circle 3", { exact: true }),
    ).toBeVisible();
  });

  test("the Bestiary shows progress toward mastery", {
    tag: "@product-outcome",
  }, async ({ account, page, testData }) => {
    const setup = await life(account, testData);
    await seedSlayings(setup, BURNOUT_WISP, PARTIAL_SLAYINGS);
    await seedCircleFive(setup, PARTIAL_SLAYINGS * BURNOUT_WISP.hitPoints);
    await logIn(page, account, PROFILE);
    const wisp = row(page, BURNOUT_WISP.name);
    await expect(
      wisp.getByText("Slain 3 times", { exact: true }),
    ).toBeVisible();
    await expectMastery(wisp, BURNOUT_WISP.name, "Mastery", PARTIAL_SLAYINGS);
  });

  test("ten slayings master a monster", { tag: "@product-outcome" }, async ({
    account,
    page,
    testData,
  }) => {
    const setup = await life(account, testData);
    await seedSlayings(setup, DAWDLE_IMP, FULL_SLAYINGS);
    await logIn(page, account, PROFILE);
    const imp = row(page, DAWDLE_IMP.name);
    await expect(
      imp.getByText("Slain 12 times", { exact: true }),
    ).toBeVisible();
    await expectMastery(imp, DAWDLE_IMP.name, "★ Mastered", 10);
  });

  test("an unslain unlocked monster shows an empty meter", {
    tag: "@product-outcome",
  }, async ({ account, page, testData }) => {
    await seedCircleFive(await life(account, testData));
    await logIn(page, account, PROFILE);
    const gnome = "Clutter Gnome";
    const gnomeRow = row(page, gnome);
    await expect(
      gnomeRow.getByText("Not yet slain", { exact: true }),
    ).toBeVisible();
    await expectMastery(gnomeRow, gnome, "Mastery", 0);
  });

  test("a locked monster shows no meter", {
    tag: "@product-outcome",
  }, async ({ account, page, testData }) => {
    await seedCircleFive(await life(account, testData));
    await logIn(page, account, PROFILE);
    const spectre = row(page, "Someday Spectre");
    await expect(spectre.getByText("Circle 6", { exact: true })).toBeVisible();
    await expect(spectre.getByRole("meter")).toHaveCount(0);
  });

  test("taking back a slaying lowers mastery", {
    tag: "@product-outcome",
  }, async ({ account, page, testData }) => {
    const setup = await life(account, testData);
    await seedSlayings(setup, DAWDLE_IMP, SLAYINGS_BEFORE_LAST_HIT);
    await seedFight(
      account,
      DAWDLE_IMP.id,
      daysAgo(setup, DAWDLE_IMP.hitPoints - 1, 1),
    );
    await seedHits(setup, DAWDLE_IMP.hitPoints, true);
    await logIn(page, account, PROFILE);
    const imp = row(page, DAWDLE_IMP.name);
    await expectMastery(imp, DAWDLE_IMP.name, "★ Mastered", 10);
    await open(page, HOME_PATH);
    await click(stretchSquare(page, setup));
    await expect(
      page.getByRole(...named("meter", FIGHTS_COPY.meter(DAWDLE_IMP.name))),
    ).toBeVisible();
    await open(page, PROFILE);
    await expectMastery(
      imp,
      DAWDLE_IMP.name,
      "Mastery",
      SLAYINGS_BEFORE_LAST_HIT,
    );
  });
});
