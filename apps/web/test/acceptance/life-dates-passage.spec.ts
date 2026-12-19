// Issue #1326's scenarios, one test each, through the built site: every
// Life has a Dates list from the start, after its Tasks and Ideas lists. A
// new Life is made with it, a removed one doesn't come back, and Home's
// Coming up shows its dates. A new quest other than Life starts as before,
// with Tasks and Ideas alone. The migration's scenarios, which run the
// migrations rather than the site, are in
// test/integration/drizzle/life-dates-list.server.test.ts.

import { expect, type Locator, type Page } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { passages } from "@/server/infrastructure/db/tables/passages.ts";
import { readGrimoireToday } from "@/server/reads/passages/date-store.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import { findUserByEmail } from "@/server/writes/accounts/users-store.ts";
import { ensureLife, LIFE_NAME } from "@/server/writes/grimoires/store.ts";
import { writePassageContents } from "@/server/writes/passages/spell-store.ts";
import type { GrimoireId, UserId } from "@/shared/domain/ids.ts";
import { HOME_PATH } from "@/shared/domain/routes.ts";
import { addDays } from "@/shared/domain/streaks/streaks.ts";
import { ACCOUNT_COPY } from "@/shared/presentation/copy/account.ts";
import { DATES_COPY } from "@/shared/presentation/copy/dates.ts";
import { GRIMOIRE_OVERVIEW_COPY } from "@/shared/presentation/copy/grimoire-overview.ts";
import { LIBRARY_COPY } from "@/shared/presentation/copy/library.ts";
import { LINK_PAGE_COPY } from "@/shared/presentation/copy/login.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import { click, fill, open as openPage } from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";
import { newSignInLink, signInByLink } from "../system/sign-in-pages.ts";
import { ownLife } from "./life-test-kit.ts";

// How many days from the quest's today Mom's birthday is.
const BIRTHDAY = 11;
const TASKS = /^Tasks\b/u;
const IDEAS = /^Ideas\b/u;
const DATES = /^Prophecies\b/u;

const ALL_PASSAGES = new RegExp(
  `^${GRIMOIRE_OVERVIEW_COPY.allPassages.title}\\b`,
  "u",
);

// The quest Overview's table of all its lists, pinned or not.
function allPassages(page: Page): Locator {
  return page.getByRole(...named("region", ALL_PASSAGES));
}

// The names of the quest's lists in its All lists table, in their order:
// each links to its list.
function passageNames(page: Page): Locator {
  return allPassages(page).getByRole("rowheader").getByRole("link");
}

async function lifeOf(user: UserId): Promise<GrimoireId> {
  return (await ownLife(user)).id;
}

test.describe("use_case_life", () => {
  test("a new Life has Tasks, Ideas and Dates", async ({
    newAddress,
    page,
  }) => {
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

    await openPage(page, "/library");
    const pinned = page.getByRole(...named("region", LIBRARY_COPY.pinned));
    await click(pinned.getByRole(...named("link", LIFE_NAME)));
    await expect(page).toHaveURL(`/grimoires/${life}`);

    await expect(passageNames(page)).toHaveText([TASKS, IDEAS, DATES]);
    await expect(
      allPassages(page)
        .getByRole("row")
        .filter({ has: page.getByRole(...named("link", DATES)) }),
    ).toContainText(GRIMOIRE_OVERVIEW_COPY.passageSize("date", 0));
    expect(
      (await readPassages(user.id, life)).map(({ name, type }) => ({
        name,
        type,
      })),
    ).toStrictEqual([
      { name: "Tasks", type: "task" },
      { name: "Ideas", type: "plain" },
      { name: "Prophecies", type: "date" },
    ]);
  });

  test("a removed Dates list stays removed", async ({ account, page }) => {
    await ensureLife(account.id);
    const life = await lifeOf(account.id);
    // The site has no control that removes a list of list items, so the
    // list is removed in the database.
    await getDb()
      .delete(passages)
      .where(and(eq(passages.questId, life), eq(passages.type, "date")));

    await signInByLink(page, account.email);
    await openPage(page, `/grimoires/${life}`);

    await expect(passageNames(page)).toHaveText([TASKS, IDEAS]);
    expect(
      (await readPassages(account.id, life)).map(({ name }) => name),
    ).toStrictEqual(["Tasks", "Ideas"]);
  });
});

test.describe("use_case_home_prophecies", () => {
  test("dates from Life show on Home", async ({ account, page }) => {
    await ensureLife(account.id);
    const life = await lifeOf(account.id);
    const dates = (await readPassages(account.id, life)).find(
      ({ name }) => name === "Prophecies",
    );
    const today = await readGrimoireToday(account.id, life);
    requireTestCondition(
      dates !== undefined && today !== undefined,
      "Life has no Dates list",
    );
    await writePassageContents(account.id, life, dates.id, {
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
