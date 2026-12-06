// The Activity Log lists damage on the member's today when the quest
// owner's midnight falls during that day.
//
// The site's clock is real, and the zones are chosen by their hour now.
// The owner's last midnight came about eight hours ago, and the member's
// about fourteen, so that midnight fell on the member's today. With
// fixed-offset zones this can't always make the owner's zone the one ahead,
// as the issue's Given says, but the damage falls on the member's today
// either way, which is what the scenario turns on. No midnight passes in
// either zone during the test.

import { expect } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { saveTimeZone, type User } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { questMembers } from "@/db/tables/quest-members.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { SNOOZE_IMP } from "../support/fights-test-kit.ts";
import { sitePanel } from "../support/parts/site-panel/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
import { named } from "../support/stable/named.ts";
import { click } from "../support/stable/playwright.ts";
import {
  testDatabaseTime,
  zoneAt,
} from "../support/test-database/clock-test-kit.ts";
import { seedFight } from "../support/test-database/fight-test-kit.ts";
import {
  daysAgo,
  type Life,
  life,
  STRETCH,
} from "./badlands-fight-test-kit.ts";

const OWNER_HOUR = 8;
const MEMBER_HOUR = 14;
const TODAY_TABLE = new RegExp(`^${ACTIVITY_LOG_COPY.today}`, "u");

// Makes member, in the zone where it is about MEMBER_HOUR now, a member of
// the owner's quest, in a fight since an hour into the owner's yesterday.
async function joinLife(setup: Life, member: User): Promise<void> {
  const now = await testDatabaseTime();
  const timeZone = zoneAt(now, MEMBER_HOUR);
  if (!(await saveTimeZone(member.id, timeZone))) {
    throw new Error(`The time zone ${timeZone} was not saved`);
  }
  await addMember(setup.account, setup.quest.id, member);
  const joined = daysAgo(setup, 1, 1);
  await seedFight(member, SNOOZE_IMP.id, joined);
  await getDb()
    .update(questMembers)
    .set({ joinedAt: joined })
    .where(
      and(
        eq(questMembers.questId, setup.quest.id),
        eq(questMembers.userId, member.id),
      ),
    );
}

test.describe("use_case_health", () => {
  test("the Activity Log groups shared quest damage by the member’s day", async ({
    account,
    otherAccount,
    page,
    testData,
  }) => {
    // The owner's quest Life, whose daily task Stretch the member saw
    // missed in the owner's yesterday.
    const setup = await life(account, testData, OWNER_HOUR);
    await joinLife(setup, otherAccount);
    await logIn(page, otherAccount);

    const vitals = page.getByRole(...named("region", HEALTH_COPY.heading));
    await expect(
      vitals.getByRole(...named("link", HEALTH_COPY.logLink)),
    ).toHaveCount(0);
    await expect(
      vitals.getByText(ACTIVITY_LOG_COPY.today, { exact: true }),
    ).toHaveCount(0);
    const panel = await sitePanel.open(page);
    await click(panel.getByRole(...named("link", HEALTH_COPY.logLink)));

    await expect(page).toHaveURL("/activity-log");
    await expect(
      page
        .getByRole(...named("table", TODAY_TABLE))
        .getByRole("row")
        .filter({ hasText: ACTIVITY_LOG_COPY.attacked(SNOOZE_IMP.name) }),
    ).toContainText(STRETCH);
  });
});
