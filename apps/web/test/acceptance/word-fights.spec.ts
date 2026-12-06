import { expect, type Page } from "@playwright/test";
import { type EssayAddress, saveParagraph } from "@/essays/essay-store.ts";
import { paragraphPath } from "@/essays/paragraph.ts";
import { saveList } from "@/lists/list-store.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { EXPERIENCE_COPY } from "@/ui/copy/experience.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import { click, fillEditable, open } from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";
import { seedFight } from "../support/test-database/fight-test-kit.ts";
import {
  daysAgo,
  type Life,
  life,
  stretchSquare,
} from "./badlands-fight-test-kit.ts";

const MORNING = 8;
const FIRST_SAVE_WORDS = 120;
const TODAY_WORDS = 300;
const WORDS_FOR_ONE_HALF_DAMAGE_HIT = 200;
const SPINE_BEETLE_GOAL = 200;
const SLAYING_WORDS = 1000;

async function essayFor({ account, quest }: Life): Promise<EssayAddress> {
  const essay = await saveList(account.id, quest.id, {
    type: "essay",
    name: "Chapter 2",
  });
  requireTestCondition(
    essay !== undefined && typeof essay !== "string",
    "The essay did not save",
  );
  return { questId: quest.id, essayId: essay.id };
}

async function saveWords(
  setup: Life,
  count: number,
  days: number,
): Promise<void> {
  const address = await essayFor(setup);
  const save = await saveParagraph(
    setup.account.id,
    address,
    { text: "draft ".repeat(count).trim() },
    daysAgo(setup, days, MORNING),
  );
  requireTestCondition(save.kind === "saved", "The words did not save");
}

function health(page: Page): ReturnType<Page["getByRole"]> {
  return page.getByRole(...named("meter", HEALTH_COPY.health));
}

test.describe("use_case_word_fight", () => {
  test("saved words hit the Spine Beetle and appear in the Activity Log", async ({
    account,
    page,
    testData,
  }) => {
    const setup = await life(account, testData);
    await seedFight(account, "spine-beetle", daysAgo(setup, 0, 1));
    await saveWords(setup, TODAY_WORDS, 0);

    await logIn(page, account);
    await expect(
      page.getByRole(...named("meter", "Spine Beetle’s words")),
    ).toHaveAttribute("value", "700");
    await expect(
      page.getByText("300 of 200 words", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(FIGHTS_COPY.wordGoalMet, { exact: true }),
    ).toBeVisible();

    await open(page, "/activity-log");
    await expect(
      page.getByText(ACTIVITY_LOG_COPY.wordHit("Spine Beetle", "300"), {
        exact: true,
      }),
    ).toBeVisible();
  });

  test("saving words shows the damage they deal in the notice", async ({
    account,
    page,
    testData,
  }) => {
    const setup = await life(account, testData);
    const address = await essayFor(setup);
    await seedFight(account, "spine-beetle", daysAgo(setup, 0, 1));

    await logIn(page, account, paragraphPath(address, {}));
    await fillEditable(
      page.getByRole(...named("textbox", ESSAY_COPY.paragraphText)),
      "draft ".repeat(TODAY_WORDS).trim(),
    );
    await click(page.getByRole(...named("button", ESSAY_COPY.save)));
    const feedback = page.getByRole(
      ...named("status", EXPERIENCE_COPY.heading),
    );
    await expect(feedback).toContainText("+3 experience");
    await expect(feedback).toContainText("damage dealt");
    await expect(
      feedback.getByRole(...named("img", "Spine Beetle")),
    ).toBeVisible();
  });

  test("a recurring check-off heals without hitting the Spine Beetle", async ({
    account,
    page,
    testData,
  }) => {
    const setup = await life(account, testData);
    await essayFor(setup);
    await seedFight(account, "spine-beetle", daysAgo(setup, 1, 1));

    await logIn(page, account);
    await expect(health(page)).toHaveAttribute("value", "96");
    await click(stretchSquare(page, setup));
    await expect(health(page)).toHaveAttribute("value", "97");
    await expect(
      page.getByRole(...named("meter", "Spine Beetle’s words")),
    ).toHaveAttribute("value", "1000");
  });

  test("the midnight shortfall takes two health for eighty missing words", async ({
    account,
    page,
    testData,
  }) => {
    const setup = await life(account, testData);
    await seedFight(account, "spine-beetle", daysAgo(setup, 1, 1));
    await saveWords(setup, FIRST_SAVE_WORDS, 1);

    await logIn(page, account, "/activity-log");
    await expect(health(page)).toHaveAttribute("value", "98");
    await expect(
      page.getByText(
        ACTIVITY_LOG_COPY.wordsWritten(FIRST_SAVE_WORDS, SPINE_BEETLE_GOAL),
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      page.getByText("80 words short", { exact: true }),
    ).toBeVisible();
  });

  test("saved words deal half damage to the Clutter Gnome", async ({
    account,
    page,
    testData,
  }) => {
    const setup = await life(account, testData);
    await seedFight(account, "clutter-gnome", daysAgo(setup, 0, 1));
    await saveWords(setup, WORDS_FOR_ONE_HALF_DAMAGE_HIT, 0);

    await logIn(page, account);
    await expect(
      page.getByRole(...named("meter", "Clutter Gnome’s hit points")),
    ).toHaveAttribute("value", "20");
  });

  test("a slaying and its experience replay after another fight starts", async ({
    account,
    page,
    testData,
  }) => {
    const setup = await life(account, testData);
    await seedFight(account, "spine-beetle", daysAgo(setup, 0, 1));
    await saveWords(setup, SLAYING_WORDS, 0);

    await logIn(page, account, "/badlands");
    await click(
      page.getByRole(
        ...named("button", FIGHTS_COPY.fightMonster("Snooze Imp")),
      ),
    );
    await expect(
      page.getByRole(...named("link", FIGHTS_COPY.fightOnHome)),
    ).toBeVisible();
    await open(page, "/activity-log");
    const slaying = page
      .getByRole("row")
      .filter({ hasText: `${ACTIVITY_LOG_COPY.slain}Spine Beetle` });
    await expect(slaying.getByRole(...named("cell", "+10"))).toBeVisible();
  });
});
