import { QUESTS_COPY } from "@/ui/copy/quests.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { sitePanel } from "../support/parts/site-panel/playwright.ts";
import { named } from "../support/stable/named.ts";
// The browser's Back and Forward buttons across the signed-in site, which
// only the built site's App Router can show: its router cache, its
// redirects after a Server Action, the header slot, and choices kept in the
// address. Each test is grouped under the use case whose pages it goes back
// through.

import { expect, type Page } from "@playwright/test";
import { HTTP_STATUS } from "@/http-status.ts";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { CREDITS_COPY } from "@/ui/copy/credits.ts";
import { FINDER_COPY } from "@/ui/copy/finder.ts";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { LOGIN_COPY } from "@/ui/copy/login.ts";
import { PROBLEMS_COPY } from "@/ui/copy/problems.ts";
import { QUEST_MEMBERS_COPY } from "@/ui/copy/quest-members.ts";
import { QUEST_STATUS_COPY } from "@/ui/copy/quest-status.ts";
import {
  NEW_QUEST_COPY,
  QUEST_COPY,
  QUEST_FINDER_COPY,
} from "@/ui/copy/quests.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
import {
  click,
  fill,
  open as openPage,
  revisit,
  select,
  settled,
} from "../support/stable/playwright.ts";
import { testData as dataOf } from "../support/test-database/data-test-kit.ts";

// Tab names, which end in their counts, and addresses the tests wait for.
const COMPLETED_TAB = /^Completed/u;
const ACTIVE_TAB = /^Active/u;
const GARD_SEARCH = /[?&]q=Gard(?:&|$)/u;
const COMPLETED_STATUS = /[?&]status=completed(?:&|$)/u;
const QUEST_PAGE = /\/quests\/[^/?]+$/u;
const YOURS_TAB = /^Yours/u;
const OWN_FILTER = /filter=own/u;
const MORNING_SEARCH = /q=Morning/u;
const FORGOTTEN_FILTER = /filter=forgotten/u;
const TIMER_25_15 = /^[^?]*\/timer\/25\/15\/\d+/u;
const SIGN_IN_PAGE = /\/login/u;

// The trail band's heading, which names the page.
function trailHeading(page: Page): ReturnType<Page["getByRole"]> {
  return page
    .getByRole(...named("region", SITE_COPY.breadcrumbs))
    .getByRole("heading", { level: 1 });
}

// Checks the trail band names the page heading, under the parents given.
async function expectTrail(
  page: Page,
  heading: string,
  parents: readonly string[],
): Promise<void> {
  await expect(trailHeading(page)).toHaveText(heading);
  const links = page
    .getByRole(...named("navigation", SITE_COPY.breadcrumbs))
    .getByRole("link");
  await expect(links).toHaveText([...parents]);
}

// The quests listed under the status chosen on Quests.
function listedQuests(page: Page): ReturnType<Page["getByRole"]> {
  return page.getByRole("tabpanel");
}

// Opens the quest from Quests, as the Active tab lists it.
async function openFromQuests(page: Page, name: string): Promise<void> {
  await click(page.getByRole(...named("link", QUESTS_COPY.headerLink)));
  await click(listedQuests(page).getByRole(...named("link", name)));
  await expectTrail(page, name, [HOME_COPY.headerLink, QUESTS_COPY.headerLink]);
}

test.describe("use_case_open_quest", () => {
  test("choosing Back and Forward keep the trail band in step with the page", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    const quest = await testData.quest("Garden");
    await testData.task(quest, "Order seeds");
    const rite = await testData.rite("Morning pages");
    await logIn(page, account);

    await test.step("going forward through the site", async () => {
      await click(page.getByRole(...named("link", QUESTS_COPY.headerLink)));
      await expectTrail(page, QUESTS_COPY.headerLink, [HOME_COPY.headerLink]);
      await click(
        page.getByRole("tabpanel").getByRole(...named("link", "Garden")),
      );
      await expectTrail(page, "Garden", [
        HOME_COPY.headerLink,
        QUESTS_COPY.headerLink,
      ]);
      await click(page.getByRole(...named("link", HOME_COPY.headerLink)));
      await click(page.getByRole(...named("link", GRIMOIRE_COPY.heading)));
      await expectTrail(page, GRIMOIRE_COPY.heading, [HOME_COPY.headerLink]);
      await click(page.getByRole(...named("link", rite.name)));
      await expectTrail(page, rite.name, [
        HOME_COPY.headerLink,
        GRIMOIRE_COPY.heading,
      ]);
    });

    await test.step("Back walks the trail band back", async () => {
      await revisit(page, "back");
      await expectTrail(page, GRIMOIRE_COPY.heading, [HOME_COPY.headerLink]);
      await revisit(page, "back");
      await expectTrail(page, HOME_COPY.heading, []);
      await revisit(page, "back");
      await expectTrail(page, "Garden", [
        HOME_COPY.headerLink,
        QUESTS_COPY.headerLink,
      ]);
      await revisit(page, "back");
      await expectTrail(page, QUESTS_COPY.headerLink, [HOME_COPY.headerLink]);
    });

    await test.step("Forward walks it forward again", async () => {
      await revisit(page, "forward");
      await expectTrail(page, "Garden", [
        HOME_COPY.headerLink,
        QUESTS_COPY.headerLink,
      ]);
      await revisit(page, "forward");
      await expectTrail(page, HOME_COPY.heading, []);
      await revisit(page, "forward");
      await expectTrail(page, GRIMOIRE_COPY.heading, [HOME_COPY.headerLink]);
      await revisit(page, "forward");
      await expectTrail(page, rite.name, [
        HOME_COPY.headerLink,
        GRIMOIRE_COPY.heading,
      ]);
      await expect(page).toHaveURL(`/grimoire/${rite.id}`);
    });
  });
});

test.describe("use_case_home_tasks", () => {
  test("a task checked off in its quest has left Home after Back", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    const quest = await testData.quest("Garden");
    await testData.task(quest, "Order seeds");
    await logIn(page, account);
    const tasks = page.getByRole(...named("region", HOME_COPY.tasksHeading));
    await expect(
      tasks.getByRole(...named("checkbox", "Order seeds")),
    ).toBeVisible();

    await click(tasks.getByRole(...named("link", "Garden")));
    const checkOff = page
      .getByRole(...named("list", LISTS_COPY.types.task))
      .getByRole(...named("checkbox", LISTS_COPY.checkOff));
    await click(checkOff);
    await expect(
      page.getByRole(...named("list", LISTS_COPY.types.task)),
    ).toHaveCount(0);
    // The quest can hide the task as soon as it is checked. Undo needs
    // the saved check-off, after which Back should see the updated Home.
    await expect(
      page.getByRole(...named("button", LISTS_COPY.undo)),
    ).toBeEnabled();

    await revisit(page, "back");

    await expect(trailHeading(page)).toHaveText(HOME_COPY.heading);
    await expect(tasks.getByText(HOME_COPY.noTasks)).toBeVisible();
    await expect(
      tasks.getByRole(...named("checkbox", "Order seeds")),
    ).toHaveCount(0);
  });
});

test.describe("use_case_find_quest", () => {
  test("going Back from a found quest brings the search and status back, and typing added no steps to Back", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    const quest = await testData.quest("Garden");
    await logIn(page, account);
    await click(page.getByRole(...named("link", QUESTS_COPY.headerLink)));
    const completed = page.getByRole(...named("tab", COMPLETED_TAB));
    await click(completed);
    await expect(page).toHaveURL("/quests?status=completed");
    const search = page.getByRole(
      ...named("searchbox", QUEST_FINDER_COPY.searchLabel),
    );
    await search.pressSequentially("Gard");
    await expect(page).toHaveURL(GARD_SEARCH);
    await expect(page).toHaveURL(COMPLETED_STATUS);

    await click(page.getByRole(...named("link", quest.name)));
    await expectTrail(page, quest.name, [
      HOME_COPY.headerLink,
      QUESTS_COPY.headerLink,
    ]);
    await revisit(page, "back");

    await expect(page).toHaveURL(GARD_SEARCH);
    await expect(page).toHaveURL(COMPLETED_STATUS);
    await expect(search).toHaveValue("Gard");
    const found = page.getByRole(...named("link", quest.name));
    await expect(found).toBeVisible();
    // The status tabs give way to the results while a search is typed.
    await click(page.getByRole(...named("button", FINDER_COPY.clear)));
    await expect(completed).toHaveAttribute("aria-selected", "true");

    await revisit(page, "back");
    await expectTrail(page, HOME_COPY.heading, []);
  });
});

test.describe("use_case_view_quests", () => {
  test("going Back to Quests keeps the status chosen there", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page }) => {
    await logIn(page, account);
    await click(page.getByRole(...named("link", QUESTS_COPY.headerLink)));
    const completed = page.getByRole(...named("tab", COMPLETED_TAB));
    await click(completed);
    await expect(page).toHaveURL("/quests?status=completed");

    await click(page.getByRole(...named("link", HOME_COPY.headerLink)));
    await expectTrail(page, HOME_COPY.heading, []);
    await revisit(page, "back");

    await expect(page).toHaveURL("/quests?status=completed");
    await expect(completed).toHaveAttribute("aria-selected", "true");
  });
});

test.describe("use_case_grimoire_page", () => {
  test("going Back to the Grimoire keeps the tab and search chosen there", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    const rite = await testData.rite("Morning pages");
    await logIn(page, account);
    await click(page.getByRole(...named("link", GRIMOIRE_COPY.heading)));
    const yours = page.getByRole(...named("tab", YOURS_TAB));
    await click(yours);
    const search = page.getByRole(
      ...named("searchbox", GRIMOIRE_COPY.searchLabel),
    );
    await search.pressSequentially("Morning");
    await expect(page).toHaveURL(OWN_FILTER);
    await expect(page).toHaveURL(MORNING_SEARCH);

    await click(page.getByRole(...named("link", rite.name)));
    await expectTrail(page, rite.name, [
      HOME_COPY.headerLink,
      GRIMOIRE_COPY.heading,
    ]);
    await revisit(page, "back");

    await expect(yours).toHaveAttribute("aria-selected", "true");
    await expect(search).toHaveValue("Morning");
    await expect(page.getByRole(...named("link", rite.name))).toBeVisible();
  });
});

test.describe("use_case_retire_definitions", () => {
  test("going Back from the Forgotten tab shows the rite forgotten, not editable", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    const rite = await testData.rite("Morning pages");
    await logIn(page, account);
    await openPage(page, `/grimoire/${rite.id}`);
    const forget = page.getByRole(...named("button", GRIMOIRE_COPY.forget));
    await click(forget);
    await expect(page).toHaveURL(FORGOTTEN_FILTER);
    await expect(
      page.getByText(GRIMOIRE_COPY.changed.forget(rite.name)),
    ).toBeVisible();

    await revisit(page, "back");

    await expect(page).toHaveURL(`/grimoire/${rite.id}`);
    await expect(
      page.getByRole(...named("button", GRIMOIRE_COPY.restore)),
    ).toBeVisible();
    await expect(
      page.getByRole(...named("button", GRIMOIRE_COPY.save)),
    ).toHaveCount(0);
  });
});

test.describe("use_case_delete_retired_definition", () => {
  test("going Back to a deleted rite's page says it can't be found", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    const rite = await testData.rite("Morning pages");
    await logIn(page, account);
    await openPage(page, `/grimoire/${rite.id}`);
    const forget = page.getByRole(...named("button", GRIMOIRE_COPY.forget));
    await click(forget);
    await expect(page).toHaveURL(FORGOTTEN_FILTER);
    const remove = page.getByRole(...named("button", GRIMOIRE_COPY.delete));
    await click(remove);
    await click(
      page
        .getByRole(
          ...named("alertdialog", GRIMOIRE_COPY.confirmDelete(rite.name)),
        )
        .getByRole(...named("button", GRIMOIRE_COPY.delete)),
    );
    await expect(page.getByText(GRIMOIRE_COPY.changed.delete)).toBeVisible();

    await test.step("Back to the Forgotten tab no longer lists it", async () => {
      await revisit(page, "back");

      await expect(page).toHaveURL(FORGOTTEN_FILTER);
      await expect(page.getByRole(...named("link", rite.name))).toHaveCount(0);
    });

    await test.step("Back to its page says it can't be found", async () => {
      await revisit(page, "back");

      await expect(page).toHaveURL(`/grimoire/${rite.id}`);
      await expect(
        page.getByRole(...named("heading", PROBLEMS_COPY.notFoundHeading)),
      ).toBeVisible();
      await expect(
        page.getByRole(...named("button", GRIMOIRE_COPY.restore)),
      ).toHaveCount(0);
    });
  });
});

test.describe("use_case_remove_quest_member", () => {
  test("going Back to a quest the member left shows it as missing", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, otherAccount, page }) => {
    const quest = await dataOf(otherAccount).quest("Shared garden");
    await addMember(otherAccount, quest.id, account);
    await logIn(page, account);
    await click(page.getByRole(...named("link", QUESTS_COPY.headerLink)));
    await click(
      page.getByRole("tabpanel").getByRole(...named("link", quest.name)),
    );
    await expectTrail(page, quest.name, [
      HOME_COPY.headerLink,
      QUESTS_COPY.headerLink,
    ]);
    await openPage(page, `/quests/${quest.id}?section=members`);
    const leave = page.getByRole(...named("button", QUEST_MEMBERS_COPY.leave));
    await click(leave);
    const question = page.getByRole(
      ...named("alertdialog", QUEST_MEMBERS_COPY.leave),
    );
    await click(
      question.getByRole(...named("button", QUEST_MEMBERS_COPY.leaveCancel)),
    );
    await expect(question).toBeHidden();
    await expect(leave).toBeFocused();
    await click(leave);
    await click(
      question.getByRole(
        ...named("button", QUEST_MEMBERS_COPY.leaveConfirmButton),
      ),
    );
    await expect(page).toHaveURL("/");

    await revisit(page, "back");

    await expect(page).toHaveURL(`/quests/${quest.id}`);
    await expect(
      page.getByRole(...named("heading", PROBLEMS_COPY.notFoundHeading)),
    ).toBeVisible();
    await expect(
      page.getByRole(...named("heading", quest.name, { level: 2 })),
    ).toHaveCount(0);
  });
});

test.describe("use_case_timer_return_to_setup", () => {
  test("going Back from a timer offers its lengths, and Forward returns to the same timer", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page }) => {
    await logIn(page, account);
    await click(page.getByRole(...named("link", TIMER_COPY.panelLink)));
    const work = page.getByRole(...named("combobox", TIMER_COPY.workLabel));
    const rest = page.getByRole(...named("combobox", TIMER_COPY.breakLabel));
    await select(work, { label: "25 minutes" });
    await select(rest, { label: "15 minutes" });
    await click(page.getByRole(...named("button", TIMER_COPY.start)));
    await expect(page).toHaveURL(TIMER_25_15);
    const timerUrl = page.url();

    await revisit(page, "back");

    await expect(page).toHaveURL("/timer");
    await expect(work).toHaveValue("25");
    await expect(rest).toHaveValue("15");

    await revisit(page, "forward");
    await expect(page).toHaveURL(timerUrl);
  });
});

test.describe("use_case_sign_out", () => {
  test("going Back after signing out shows nothing of the account", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    const quest = await testData.quest("Private garden");
    await logIn(page, account);
    await openPage(page, `/quests/${quest.id}`);
    await expectTrail(page, quest.name, [
      HOME_COPY.headerLink,
      QUESTS_COPY.headerLink,
    ]);
    await openPage(page, "/settings#security");
    const signOut = page.getByRole(...named("button", ACCOUNT_COPY.signOut));
    await click(signOut);
    await expect(page).toHaveURL(SIGN_IN_PAGE);

    // Each Back lands before the next: Settings, signed out, sends the
    // browser on to sign in.
    await revisit(page, "back");
    await expect(page).toHaveURL(SIGN_IN_PAGE);
    await settled(page, {
      title: LOGIN_COPY.title,
      destination: page.getByRole(...named("button", LOGIN_COPY.send)),
    });
    await revisit(page, "back");

    await expect(page.getByText(quest.name)).toHaveCount(0);
    await expect(page).toHaveURL(SIGN_IN_PAGE);
  });
});

test.describe("use_case_new_quest", () => {
  test("going Back from a new quest returns to Quests with it listed once and the dialog closed", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page }) => {
    await logIn(page, account);
    await click(page.getByRole(...named("link", QUESTS_COPY.headerLink)));
    const open = page.getByRole(...named("button", NEW_QUEST_COPY.open));
    await click(open);
    const dialog = page.getByRole(...named("dialog", NEW_QUEST_COPY.title));
    await fill(
      dialog.getByRole(...named("textbox", NEW_QUEST_COPY.nameLabel)),
      "Pottery",
    );
    await click(dialog.getByRole(...named("button", NEW_QUEST_COPY.start)));
    await expect(page).toHaveURL(QUEST_PAGE);
    await expectTrail(page, "Pottery", [
      HOME_COPY.headerLink,
      QUESTS_COPY.headerLink,
    ]);

    await revisit(page, "back");

    await expect(page).toHaveURL("/quests");
    await expect(dialog).toHaveCount(0);
    await expect(
      listedQuests(page).getByRole(...named("link", "Pottery")),
    ).toHaveCount(1);
  });
});

test.describe("use_case_rename_quest", () => {
  test("going Back to Quests after renaming a quest lists it by its new name", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    await testData.quest("Garden");
    await logIn(page, account);
    await openFromQuests(page, "Garden");
    const rename = page.getByRole(...named("button", QUEST_COPY.rename));
    await click(rename);
    await fill(
      page.getByRole(...named("textbox", QUEST_COPY.titleLabel)),
      "Vegetable garden",
    );
    await click(page.getByRole(...named("button", QUEST_COPY.saveTitle)));
    await expect(page.getByText(QUEST_COPY.titleSaved)).toBeVisible();

    await revisit(page, "back");

    await expect(page).toHaveURL("/quests");
    await expect(
      listedQuests(page).getByRole(...named("link", "Vegetable garden")),
    ).toBeVisible();
    await expect(
      listedQuests(page).getByRole(...named("link", "Garden")),
    ).toHaveCount(0);
  });
});

test.describe("use_case_change_quest_status", () => {
  test("going Back to Quests after completing a quest lists it under Completed, not Active", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    await testData.quest("Garden");
    await logIn(page, account);
    await openFromQuests(page, "Garden");
    const complete = page.getByRole(
      ...named("button", QUEST_STATUS_COPY.complete),
    );
    await click(complete);
    await expect(
      page.getByText(QUEST_STATUS_COPY.saved.completed),
    ).toBeVisible();

    await revisit(page, "back");

    await expect(page).toHaveURL("/quests");
    await expect(page.getByRole(...named("tab", ACTIVE_TAB))).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(
      listedQuests(page).getByRole(...named("link", "Garden")),
    ).toHaveCount(0);
    await click(page.getByRole(...named("tab", COMPLETED_TAB)));
    await expect(
      listedQuests(page).getByRole(...named("link", "Garden")),
    ).toBeVisible();
  });
});

test.describe("use_case_open_missing_page", () => {
  test("going Back from a missing quest brings Quests back whole", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    await testData.quest("Garden");
    await logIn(page, account);
    await click(page.getByRole(...named("link", QUESTS_COPY.headerLink)));
    await expectTrail(page, QUESTS_COPY.headerLink, [HOME_COPY.headerLink]);
    await expect(
      listedQuests(page).getByRole(...named("link", "Garden")),
    ).toBeVisible();
    const response = await openPage(page, "/quests/no-such-quest");
    expect(response?.status()).toBe(HTTP_STATUS.ok);
    await expect(
      page.getByRole(...named("heading", PROBLEMS_COPY.notFoundHeading)),
    ).toBeVisible();

    await revisit(page, "back");

    await expectTrail(page, QUESTS_COPY.headerLink, [HOME_COPY.headerLink]);
    await expect(
      page.getByRole(...named("heading", PROBLEMS_COPY.notFoundHeading)),
    ).toHaveCount(0);
    await expect(
      listedQuests(page).getByRole(...named("link", "Garden")),
    ).toBeVisible();
  });
});

test.describe("use_case_see_icon_credit", () => {
  test("going Back from Credits brings Home's header back with the page", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page }) => {
    await logIn(page, account);
    await sitePanel.open(page);
    await click(page.getByRole(...named("link", CREDITS_COPY.panelLink)));
    await expect(page).toHaveURL("/credits");
    const credits = page.getByRole(
      ...named("heading", CREDITS_COPY.heading, { level: 1 }),
    );
    await expect(credits).toBeVisible();

    await revisit(page, "back");

    await expectTrail(page, HOME_COPY.heading, []);
    await expect(credits).toHaveCount(0);
    await revisit(page, "forward");
    await expect(credits).toBeVisible();
    await expect(trailHeading(page)).toHaveCount(0);
  });
});
