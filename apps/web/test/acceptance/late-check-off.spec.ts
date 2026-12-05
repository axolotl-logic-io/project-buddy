// Issue #1296's scenarios, one test each, through the built site: a
// check-off from Home's Streaks for an earlier period counts as made in
// it. It undoes that period's damage for everyone it hit, can hit the monster
// at the end of the period, and heals when made. Unchecking takes those back.
//
// The Background: the quest "Morning" has a daily task, Stretch, added
// yesterday and missed. An older daily task, Floss, missed on each of the
// ten days since the user's health began, wore them down to 70 before
// Stretch's damage, so they stand at 67.
//
// The site's clock is real. The owner's time zone is the one where it is
// about noon now, so no midnight passes during a test, and each day is
// counted from the quest's today in that zone.

import { expect, type Locator, type Page } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { saveTimeZone, type User } from "@/accounts/users-store.ts";
import { longWeekdayOf, periodName } from "@/components/calendar-days.ts";
import { getDb } from "@/db/client.ts";
import { listItems } from "@/db/tables/lists.ts";
import { questMembers } from "@/db/tables/quest-members.ts";
import { EVENT_KIND_WEIGHTS } from "@/experience/experience.ts";
import { readExperience } from "@/experience/experience-store.ts";
import { HEALING } from "@/health/health.ts";
import { writeListContents } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import type { Quest } from "@/quests/store.ts";
import { HOME_PATH } from "@/routes.ts";
import { markTaskPeriod } from "@/streaks/streak-store.ts";
import {
  addDays,
  type LocalDate,
  localDate,
  startOfDate,
} from "@/streaks/streaks.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { DAWDLE_IMP } from "../support/fights-test-kit.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
import { containing, named } from "../support/stable/named.ts";
import { click, open } from "../support/stable/playwright.ts";
import {
  noonZone,
  testDatabaseTime,
} from "../support/test-database/clock-test-kit.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";
import { seedFight } from "../support/test-database/fight-test-kit.ts";

const ACTIVITY_LOG_PATH = "/activity-log";
// The Background's health before yesterday's damage.
const WORN = 70;
// The days since the user's health began, each of which Floss missed.
const DAYS_OF_HEALTH = 10;
// How long ago Floss was added, before the user's health began.
const FLOSS_AGE = 20;
const HOUR_MS = 3_600_000;

interface Morning {
  readonly quest: Quest;
  readonly stretchNumber: number;
  readonly today: LocalDate;
  readonly healthSince: Date;
}

// The Background, for the owner: their quest "Morning" with the daily
// tasks Floss, added long ago, and Stretch, added yesterday, and their
// health begun ten days ago.
async function morning(owner: User, testData: TestData): Promise<Morning> {
  const now = await testDatabaseTime();
  const timeZone = noonZone(now);
  if (!(await saveTimeZone(owner.id, timeZone))) {
    throw new Error(`The time zone ${timeZone} was not saved`);
  }
  const quest = await testData.quest("Morning");
  const floss = await testData.task(quest, "Floss");
  const stretch = await testData.task(quest, "Stretch");
  const [tasks] = await readLists(owner.id, quest.id);
  if (tasks === undefined || stretch.taskNumber === null) {
    throw new Error("The starting lists were not saved");
  }
  await Promise.all(
    [floss, stretch].map(({ id }) =>
      writeListContents(owner.id, quest.id, tasks.id, {
        kind: "recurring",
        id,
        cadence: "daily",
      }),
    ),
  );
  const today = localDate(now, timeZone);
  const healthSince = startOfDate(addDays(today, -DAYS_OF_HEALTH), timeZone);
  const db = getDb();
  await db
    .update(listItems)
    .set({ createdAt: startOfDate(addDays(today, -FLOSS_AGE), timeZone) })
    .where(eq(listItems.id, floss.id));
  await db
    .update(listItems)
    .set({
      createdAt: new Date(
        startOfDate(addDays(today, -1), timeZone).getTime() + HOUR_MS,
      ),
    })
    .where(eq(listItems.id, stretch.id));
  await db
    .update(listItems)
    .set({ recurringSince: healthSince })
    .where(eq(listItems.questId, quest.id));
  await seedFight(owner, DAWDLE_IMP.id, healthSince);
  return {
    quest,
    stretchNumber: stretch.taskNumber,
    today,
    healthSince,
  };
}

function healthBar(page: Page): Locator {
  return page.getByRole(...named("meter", HEALTH_COPY.health));
}

function experienceShown(page: Page, experience: number): Locator {
  return page.getByText(`${String(experience)} ${HEALTH_COPY.experienceUnit}`, {
    exact: true,
  });
}

function stretchSquare(page: Page, { today }: Morning): Locator {
  return page.getByRole(
    ...named(
      "button",
      HOME_COPY.square("Stretch", periodName("daily", addDays(today, -1))),
    ),
  );
}

// The Activity Log's table for a day, by its heading's weekday.
function logDay(page: Page, date: LocalDate): Locator {
  return page.getByRole(
    ...named("table", new RegExp(`^${longWeekdayOf(date)}`, "u")),
  );
}

function logRow(table: Locator, text: string): Locator {
  return table.getByRole("row").filter({ hasText: text });
}

function damageLine(page: Page): Locator {
  return page
    .getByRole(...named("list", HEALTH_COPY.todayLabel))
    .getByRole(...named("link", containing("Floss")));
}

test.describe("use_case_health", () => {
  test("the Activity Log places a late hit before midnight", {
    tag: "@product-outcome",
  }, async ({ account, page, testData }) => {
    const setup = await morning(account, testData);
    const { experience } = await readExperience(account.id);
    await logIn(page, account);
    await expect(healthBar(page)).toHaveAttribute(
      "value",
      String(WORN - DAWDLE_IMP.attack),
    );
    await expect(experienceShown(page, experience)).toBeVisible();
    await expect(damageLine(page)).toContainText("Floss, Stretch");

    await click(stretchSquare(page, setup));

    await expect(healthBar(page)).toHaveAttribute(
      "value",
      String(WORN + HEALING),
    );
    await expect(
      experienceShown(page, experience + EVENT_KIND_WEIGHTS["checking-off"]),
    ).toBeVisible();
    await expect(damageLine(page)).toContainText(
      `${HEALTH_COPY.damage(DAWDLE_IMP.attack, [DAWDLE_IMP.name])}Floss`,
    );
    await expect(damageLine(page)).not.toContainText("Stretch");

    await open(page, ACTIVITY_LOG_PATH);
    const yesterday = logDay(page, addDays(setup.today, -1));
    const midnight = logRow(
      yesterday,
      ACTIVITY_LOG_COPY.attacked(DAWDLE_IMP.name),
    );
    await expect(midnight).toContainText("Floss");
    await expect(midnight).not.toContainText("Stretch");
    const checkOffRow = logRow(
      yesterday,
      `${ACTIVITY_LOG_COPY.checkedOff}Stretch`,
    );
    await expect(checkOffRow).toContainText(
      ACTIVITY_LOG_COPY.madeOn(periodName("daily", setup.today)),
    );
    await expect(checkOffRow).toContainText(
      ACTIVITY_LOG_COPY.hit(DAWDLE_IMP.name),
    );
    const today = page.getByRole(
      ...named("table", containing(ACTIVITY_LOG_COPY.today)),
    );
    await expect(
      logRow(today, `${ACTIVITY_LOG_COPY.healedBy}Stretch`),
    ).toBeVisible();
  });

  test("unchecking the late check-off brings the damage back", {
    tag: "@product-outcome",
  }, async ({ account, page, testData }) => {
    const setup = await morning(account, testData);
    const marked = await markTaskPeriod(
      account.id,
      setup.quest.id,
      {
        localDate: addDays(setup.today, -1),
        number: setup.stretchNumber,
        done: true,
      },
      // By the database's clock, as Home's action marks it: the site reads
      // by that clock and leaves out events recorded after its now, so a
      // runner's clock ahead of it would hide the check-off's healing.
      await testDatabaseTime(),
    );
    expect(marked).toBe(true);
    const { experience } = await readExperience(account.id);
    await logIn(page, account);
    await expect(healthBar(page)).toHaveAttribute(
      "value",
      String(WORN + HEALING),
    );
    await expect(experienceShown(page, experience)).toBeVisible();

    await click(stretchSquare(page, setup));

    await expect(healthBar(page)).toHaveAttribute(
      "value",
      String(WORN - DAWDLE_IMP.attack),
    );
    await expect(
      experienceShown(page, experience - EVENT_KIND_WEIGHTS["checking-off"]),
    ).toBeVisible();
    await open(page, ACTIVITY_LOG_PATH);
    const yesterday = logDay(page, addDays(setup.today, -1));
    await expect(
      logRow(yesterday, ACTIVITY_LOG_COPY.attacked(DAWDLE_IMP.name)),
    ).toContainText("Floss, Stretch");
    await expect(
      logRow(yesterday, ACTIVITY_LOG_COPY.checkedOff),
    ).not.toBeAttached();
  });

  test("a member's late check-off undoes the damage for everyone", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, testData }) => {
    const setup = await morning(account, testData);
    await addMember(account, setup.quest.id, otherAccount);
    // The member's health began with the owner's, and they had joined by
    // then, so the quest's missed tasks damaged them as much.
    const db = getDb();
    await seedFight(otherAccount, DAWDLE_IMP.id, setup.healthSince);
    await db
      .update(questMembers)
      .set({ joinedAt: setup.healthSince })
      .where(
        and(
          eq(questMembers.questId, setup.quest.id),
          eq(questMembers.userId, otherAccount.id),
        ),
      );
    await logIn(page, otherAccount);
    const before = WORN - DAWDLE_IMP.attack;
    await expect(healthBar(page)).toHaveAttribute("value", String(before));

    await click(stretchSquare(page, setup));

    await expect(healthBar(page)).toHaveAttribute(
      "value",
      String(WORN + HEALING),
    );
    await logIn(page, account, HOME_PATH);
    await expect(healthBar(page)).toHaveAttribute("value", String(WORN));
  });
});
