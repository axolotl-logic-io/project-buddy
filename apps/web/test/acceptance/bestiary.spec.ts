// Issue #1388, one acceptance test per scenario, through the built site.
import { expect, type Locator, type Page } from "@playwright/test";
import { MONSTERS } from "@/fights/monsters.ts";
import { HOME_PATH } from "@/routes.ts";
import { addDays, localDate, startOfDate } from "@/streaks/streaks.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { PROFILE_COPY } from "@/ui/copy/profile.ts";
import { CANDLE_MOTH, INK_IMP } from "../support/fights-test-kit.ts";
import { questPanel } from "../support/parts/quest-panel/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import { click, open } from "../support/stable/playwright.ts";
import { testDatabaseTime } from "../support/test-database/clock-test-kit.ts";
import { seedFight } from "../support/test-database/fight-test-kit.ts";
import {
  daysAgo,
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
const OUTCOME = { tag: "@product-outcome" };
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

test.describe("use_case_bestiary", () => {
  test("Counting slain monsters", OUTCOME, async ({ account, page }) => {
    const today = localDate(await testDatabaseTime(), "UTC");
    await Promise.all(
      [INK_IMP, INK_IMP, INK_IMP, CANDLE_MOTH].map((monster, index) =>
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
    const imp = row(page, INK_IMP.name);
    await expect(imp.getByText("Slain 3 times", { exact: true })).toBeVisible();
    await expect(imp.getByText(HOME_COPY.heading)).toBeVisible();
    await expect(imp.getByText(INK_IMP.line)).toBeVisible();
    await expect(
      imp.getByText(FIGHTS_COPY.attack(INK_IMP.attack)),
    ).toBeVisible();
    await expect(
      imp.getByText(FIGHTS_COPY.hitPoints(INK_IMP.hitPoints)),
    ).toBeVisible();
    await expect(
      row(page, CANDLE_MOTH.name).getByText("Slain once", { exact: true }),
    ).toBeVisible();
    const wraith = row(page, "Dust Wraith");
    await expect(
      wraith.getByText("Not yet slain", { exact: true }),
    ).toBeVisible();
  });

  test(
    "The latest slaying shows where it happened",
    OUTCOME,
    async ({ account, otherAccount, page, testData }) => {
      const setup = await thesis(account, otherAccount, testData);
      await seedFight(
        account,
        INK_IMP.id,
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
      const previousHits = INK_IMP.hitPoints - 1;
      await fighting(setup, previousHits, INK_IMP);
      await seedThesisHits(setup, previousHits);
      await openThesis(page, account, setup);
      await click(checkOff(page));
      await questPanel.open(page, { docked: true });
      await expect(
        page.getByRole(...named("button", FIGHTS_COPY.choose)),
      ).toBeVisible();
      await open(page, PROFILE);
      const imp = row(page, INK_IMP.name);
      await expect(
        imp.getByText("Slain 2 times", { exact: true }),
      ).toBeVisible();
      await expect(
        imp.getByText(DATE.format(new Date(setup.today)), { exact: true }),
      ).toBeVisible();
      await expect(imp.getByRole(...named("link", QUEST))).toHaveAttribute(
        "href",
        `/quests/${setup.quest.id}`,
      );
    },
  );

  test(
    "A shared slaying counts for each member",
    OUTCOME,
    async ({ account, otherAccount, page, newDevice, testData }) => {
      const setup = await thesis(account, otherAccount, testData);
      const previousHits = CANDLE_MOTH.hitPoints - 1;
      await fighting(setup, previousHits);
      await seedThesisHits(setup, previousHits);
      await openThesis(page, otherAccount, setup);
      await click(checkOff(page));
      await questPanel.open(page, { docked: true });
      await expect(
        page.getByRole(...named("button", FIGHTS_COPY.choose)),
      ).toBeVisible();
      await open(page, PROFILE);
      await expect(
        row(page, CANDLE_MOTH.name).getByText("Slain once", { exact: true }),
      ).toBeVisible();
      const owner = await (await newDevice()).newPage();
      await logIn(owner, account, PROFILE);
      await expect(
        row(owner, CANDLE_MOTH.name).getByText("Slain once", { exact: true }),
      ).toBeVisible();
    },
  );

  test(
    "A taken-back slaying leaves the count",
    OUTCOME,
    async ({ account, page, testData }) => {
      const setup = await life(account, testData);
      await seedFight(
        account,
        INK_IMP.id,
        daysAgo(setup, INK_IMP.hitPoints - 1, 1),
      );
      await seedHits(setup, INK_IMP.hitPoints, true);
      await logIn(page, account, PROFILE);
      await expect(
        row(page, INK_IMP.name).getByText("Slain once", { exact: true }),
      ).toBeVisible();
      await open(page, HOME_PATH);
      await click(stretchSquare(page, setup));
      await expect(
        page.getByRole(...named("meter", FIGHTS_COPY.meter(INK_IMP.name))),
      ).toBeVisible();
      await open(page, PROFILE);
      await expect(
        row(page, INK_IMP.name).getByText("Not yet slain", { exact: true }),
      ).toBeVisible();
      await expect(
        bestiary(page).getByText("0 monsters slain", { exact: true }),
      ).toBeVisible();
    },
  );

  test("No slayings yet", OUTCOME, async ({ account, page }) => {
    await logIn(page, account, PROFILE);
    const card = bestiary(page);
    await expect(
      card.getByText("0 monsters slain", { exact: true }),
    ).toBeVisible();
    await expect(
      card.getByText(
        "To start a fight, go to Home and choose Fight a monster.",
      ),
    ).toBeVisible();
    await expect(
      card.getByRole(...named("link", HOME_COPY.heading)),
    ).toHaveAttribute("href", HOME_PATH);
    await expect(
      row(page, "Dust Wraith").getByText("Circle 3", { exact: true }),
    ).toBeVisible();
  });
});
