// Issue #1326's scenarios, one test each, through the built site: every
// Life has a Dates list from the start, after its Tasks and Ideas lists. A
// new Life is made with it, a removed one doesn't come back, and Home's
// Coming up shows its dates. A new quest other than Life starts as before,
// with Tasks and Ideas alone. The migration's scenarios, which run the
// migrations rather than the site, are in
// test/component-integration/drizzle/life-dates-list.server.test.ts.

import { expect, type Locator, type Page } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { findUserByEmail } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { lists } from "@/db/tables/lists.ts";
import type { QuestId, UserId } from "@/ids.ts";
import { readQuestToday } from "@/lists/date-store.ts";
import { writeListContents } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import { readLife } from "@/quests/quest-index-store.ts";
import { ensureLife, LIFE_NAME } from "@/quests/store.ts";
import { HOME_PATH } from "@/routes.ts";
import { addDays } from "@/streaks/streaks.ts";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { LINK_PAGE_COPY } from "@/ui/copy/login.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { NEW_QUEST_COPY } from "@/ui/copy/quests.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import { click, fill, open as openPage } from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";
import { newSignInLink, signInByLink } from "../system/sign-in-pages.ts";

// How many days from the quest's today Mom's birthday is.
const BIRTHDAY = 11;
const QUEST_PAGE = /\/quests\/[^/]+$/u;
const TASKS = /^Tasks\b/u;
const IDEAS = /^Ideas\b/u;
const DATES = /^Dates\b/u;

// The headings of the quest Overview's list sections, in their order: each
// links to its list.
function listHeadings(page: Page): Locator {
  return page
    .getByRole("region")
    .getByRole("heading", { level: 3 })
    .filter({ has: page.getByRole("link") });
}

async function lifeOf(user: UserId): Promise<QuestId> {
  const life = (await readLife(user))?.quest;
  if (life === undefined) {
    throw new Error("The user has no Life");
  }
  return life.id;
}

test.describe("use_case_life", () => {
  test("a new Life has Tasks, Ideas and Dates", {
    tag: "@product-outcome",
  }, async ({ newAddress, page }) => {
    await openPage(page, await newSignInLink(page, newAddress));
    await fill(
      page.getByRole(...named("textbox", ACCOUNT_COPY.nameLabel)),
      "Mabel",
    );
    await click(page.getByRole(...named("button", LINK_PAGE_COPY.continue)));
    await expect(page).toHaveURL(HOME_PATH);
    const user = await findUserByEmail(newAddress);
    requireTestCondition(user !== undefined, "No account was made");
    const life = await lifeOf(user.id);

    await openPage(page, `/quests/${life}`);

    await expect(listHeadings(page)).toHaveText([TASKS, IDEAS, DATES]);
    await expect(page.getByRole(...named("region", DATES))).toContainText(
      QUEST_OVERVIEW_COPY.listSize("date", { total: 0, open: 0 }),
    );
    expect(
      (await readLists(user.id, life)).map(({ name, type }) => ({
        name,
        type,
      })),
    ).toStrictEqual([
      { name: "Tasks", type: "task" },
      { name: "Ideas", type: "plain" },
      { name: "Dates", type: "date" },
    ]);
  });

  test("a removed Dates list stays removed", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    await ensureLife(account.id);
    const life = await lifeOf(account.id);
    // The site has no control that removes a list of list items, so the
    // list is removed in the database.
    await getDb()
      .delete(lists)
      .where(and(eq(lists.questId, life), eq(lists.type, "date")));

    await signInByLink(page, account.email);
    await openPage(page, `/quests/${life}`);

    await expect(listHeadings(page)).toHaveText([TASKS, IDEAS]);
    expect(
      (await readLists(account.id, life)).map(({ name }) => name),
    ).toStrictEqual(["Tasks", "Ideas"]);
  });
});

test.describe("use_case_home_dates", () => {
  test("dates from Life show on Home", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    await ensureLife(account.id);
    const life = await lifeOf(account.id);
    const dates = (await readLists(account.id, life)).find(
      ({ name }) => name === "Dates",
    );
    const today = await readQuestToday(account.id, life);
    requireTestCondition(
      dates !== undefined && today !== undefined,
      "Life has no Dates list",
    );
    await writeListContents(account.id, life, dates.id, {
      kind: "add",
      text: "Mom's birthday",
      day: addDays(today, BIRTHDAY),
    });

    await logIn(page, account);

    const row = page
      .getByRole(...named("list", DATES_COPY.home.heading))
      .getByRole("listitem")
      .filter({ hasText: "Mom's birthday" });
    await expect(row.getByRole(...named("link", LIFE_NAME))).toBeVisible();
  });
});

test.describe("use_case_new_quest", () => {
  test("a new quest has no Dates list", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    await logIn(page, account, "/quests");
    const open = page.getByRole(...named("button", NEW_QUEST_COPY.open));
    await click(open);
    const dialog = page.getByRole(...named("dialog", NEW_QUEST_COPY.title));
    await fill(
      dialog.getByRole(...named("textbox", NEW_QUEST_COPY.nameLabel)),
      "Pottery",
    );
    await click(dialog.getByRole(...named("button", NEW_QUEST_COPY.start)));

    await expect(page).toHaveURL(QUEST_PAGE);
    await expect(listHeadings(page)).toHaveText([TASKS, IDEAS]);
  });
});
