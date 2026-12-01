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
import { SITE_PANEL_COPY } from "@/ui/copy/site.ts";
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
    .getByRole("region", { name: "Breadcrumbs" })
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
    .getByRole("navigation", { name: "Breadcrumbs" })
    .getByRole("link");
  await expect(links).toHaveText([...parents]);
}

// The quests listed under the status chosen on Quests.
function listedQuests(page: Page): ReturnType<Page["getByRole"]> {
  return page.getByRole("tabpanel");
}

// Opens the quest from Quests, as the Active tab lists it.
async function openFromQuests(page: Page, name: string): Promise<void> {
  await click(page.getByRole("link", { name: "Quests", exact: true }));
  await click(listedQuests(page).getByRole("link", { name, exact: true }));
  await expectTrail(page, name, ["Home", "Quests"]);
}

test.describe("use_case_open_quest", () => {
  test("Back and Forward keep the trail band in step with the page", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    const quest = await testData.quest("Garden");
    await testData.task(quest, "Order seeds");
    const rite = await testData.rite("Morning pages");
    await logIn(page, account);

    await test.step("going forward through the site", async () => {
      await click(page.getByRole("link", { name: "Quests", exact: true }));
      await expectTrail(page, "Quests", ["Home"]);
      await click(
        page.getByRole("tabpanel").getByRole("link", { name: "Garden" }),
      );
      await expectTrail(page, "Garden", ["Home", "Quests"]);
      await click(page.getByRole("link", { name: "Home", exact: true }));
      await click(page.getByRole("link", { name: "Grimoire", exact: true }));
      await expectTrail(page, "Grimoire", ["Home"]);
      await click(page.getByRole("link", { name: rite.name }));
      await expectTrail(page, rite.name, ["Home", "Grimoire"]);
    });

    await test.step("Back walks the trail band back", async () => {
      await revisit(page, "back");
      await expectTrail(page, "Grimoire", ["Home"]);
      await revisit(page, "back");
      await expectTrail(page, HOME_COPY.heading, []);
      await revisit(page, "back");
      await expectTrail(page, "Garden", ["Home", "Quests"]);
      await revisit(page, "back");
      await expectTrail(page, "Quests", ["Home"]);
    });

    await test.step("Forward walks it forward again", async () => {
      await revisit(page, "forward");
      await expectTrail(page, "Garden", ["Home", "Quests"]);
      await revisit(page, "forward");
      await expectTrail(page, HOME_COPY.heading, []);
      await revisit(page, "forward");
      await expectTrail(page, "Grimoire", ["Home"]);
      await revisit(page, "forward");
      await expectTrail(page, rite.name, ["Home", "Grimoire"]);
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
    const tasks = page.getByRole("region", {
      name: HOME_COPY.tasksHeading,
      exact: true,
    });
    await expect(
      tasks.getByRole("checkbox", { name: "Order seeds" }),
    ).toBeVisible();

    await click(tasks.getByRole("link", { name: "Garden" }));
    const checkOff = page
      .getByRole("list", { name: "Tasks" })
      .getByRole("checkbox", { name: "Check off" });
    await click(checkOff);
    await expect(page.getByRole("list", { name: "Tasks" })).toHaveCount(0);
    // The quest can hide the task as soon as it is checked. Undo needs
    // the saved check-off, after which Back should see the updated Home.
    await expect(
      page.getByRole("button", { name: LISTS_COPY.undo, exact: true }),
    ).toBeEnabled();

    await revisit(page, "back");

    await expect(trailHeading(page)).toHaveText(HOME_COPY.heading);
    await expect(tasks.getByText(HOME_COPY.noTasks)).toBeVisible();
    await expect(
      tasks.getByRole("checkbox", { name: "Order seeds" }),
    ).toHaveCount(0);
  });
});

test.describe("use_case_find_quest", () => {
  test("Back from a found quest brings the search and status back, and typing added no steps to Back", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    const quest = await testData.quest("Garden");
    await logIn(page, account);
    await click(page.getByRole("link", { name: "Quests", exact: true }));
    const completed = page.getByRole("tab", { name: COMPLETED_TAB });
    await click(completed);
    await expect(page).toHaveURL("/quests?status=completed");
    const search = page.getByRole("searchbox", {
      name: QUEST_FINDER_COPY.searchLabel,
    });
    await search.pressSequentially("Gard");
    await expect(page).toHaveURL(GARD_SEARCH);
    await expect(page).toHaveURL(COMPLETED_STATUS);

    await click(page.getByRole("link", { name: quest.name, exact: true }));
    await expectTrail(page, quest.name, ["Home", "Quests"]);
    await revisit(page, "back");

    await expect(page).toHaveURL(GARD_SEARCH);
    await expect(page).toHaveURL(COMPLETED_STATUS);
    await expect(search).toHaveValue("Gard");
    await expect(
      page.getByRole("link", { name: quest.name, exact: true }),
    ).toBeVisible();
    // The status tabs give way to the results while a search is typed.
    await click(page.getByRole("button", { name: FINDER_COPY.clear }));
    await expect(completed).toHaveAttribute("aria-selected", "true");

    await revisit(page, "back");
    await expectTrail(page, HOME_COPY.heading, []);
  });
});

test.describe("use_case_view_quests", () => {
  test("Back to Quests keeps the status chosen there", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page }) => {
    await logIn(page, account);
    await click(page.getByRole("link", { name: "Quests", exact: true }));
    const completed = page.getByRole("tab", { name: COMPLETED_TAB });
    await click(completed);
    await expect(page).toHaveURL("/quests?status=completed");

    await click(page.getByRole("link", { name: "Home", exact: true }));
    await expectTrail(page, HOME_COPY.heading, []);
    await revisit(page, "back");

    await expect(page).toHaveURL("/quests?status=completed");
    await expect(completed).toHaveAttribute("aria-selected", "true");
  });
});

test.describe("use_case_grimoire_page", () => {
  test("Back to the Grimoire keeps the tab and search chosen there", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    const rite = await testData.rite("Morning pages");
    await logIn(page, account);
    await click(page.getByRole("link", { name: "Grimoire", exact: true }));
    const yours = page.getByRole("tab", { name: YOURS_TAB });
    await click(yours);
    const search = page.getByRole("searchbox", { name: "Find a rite" });
    await search.pressSequentially("Morning");
    await expect(page).toHaveURL(OWN_FILTER);
    await expect(page).toHaveURL(MORNING_SEARCH);

    await click(page.getByRole("link", { name: rite.name }));
    await expectTrail(page, rite.name, ["Home", "Grimoire"]);
    await revisit(page, "back");

    await expect(yours).toHaveAttribute("aria-selected", "true");
    await expect(search).toHaveValue("Morning");
    await expect(page.getByRole("link", { name: rite.name })).toBeVisible();
  });
});

test.describe("use_case_retire_definitions", () => {
  test("Back from the Forgotten tab shows the rite forgotten, not editable", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    const rite = await testData.rite("Morning pages");
    await logIn(page, account);
    await openPage(page, `/grimoire/${rite.id}`);
    const forget = page.getByRole("button", { name: GRIMOIRE_COPY.forget });
    await click(forget);
    await expect(page).toHaveURL(FORGOTTEN_FILTER);
    await expect(
      page.getByText(GRIMOIRE_COPY.changed.forget(rite.name)),
    ).toBeVisible();

    await revisit(page, "back");

    await expect(page).toHaveURL(`/grimoire/${rite.id}`);
    await expect(
      page.getByRole("button", { name: GRIMOIRE_COPY.restore }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Save rite" })).toHaveCount(
      0,
    );
  });
});

test.describe("use_case_delete_retired_definition", () => {
  test("Back to a deleted rite's page says it can't be found", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    const rite = await testData.rite("Morning pages");
    await logIn(page, account);
    await openPage(page, `/grimoire/${rite.id}`);
    const forget = page.getByRole("button", { name: GRIMOIRE_COPY.forget });
    await click(forget);
    await expect(page).toHaveURL(FORGOTTEN_FILTER);
    const remove = page.getByRole("button", { name: GRIMOIRE_COPY.delete });
    await click(remove);
    await click(
      page
        .getByRole("alertdialog", {
          name: GRIMOIRE_COPY.confirmDelete(rite.name),
        })
        .getByRole("button", { name: GRIMOIRE_COPY.delete }),
    );
    await expect(page.getByText(GRIMOIRE_COPY.changed.delete)).toBeVisible();

    await test.step("Back to the Forgotten tab no longer lists it", async () => {
      await revisit(page, "back");

      await expect(page).toHaveURL(FORGOTTEN_FILTER);
      await expect(page.getByRole("link", { name: rite.name })).toHaveCount(0);
    });

    await test.step("Back to its page says it can't be found", async () => {
      await revisit(page, "back");

      await expect(page).toHaveURL(`/grimoire/${rite.id}`);
      await expect(
        page.getByRole("heading", { name: PROBLEMS_COPY.notFoundHeading }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: GRIMOIRE_COPY.restore }),
      ).toHaveCount(0);
    });
  });
});

test.describe("use_case_remove_quest_member", () => {
  test("Back to a quest the member left shows it as missing", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, otherAccount, page }) => {
    const quest = await dataOf(otherAccount).quest("Shared garden");
    await addMember(otherAccount, quest.id, account);
    await logIn(page, account);
    await click(page.getByRole("link", { name: "Quests", exact: true }));
    await click(
      page.getByRole("tabpanel").getByRole("link", { name: quest.name }),
    );
    await expectTrail(page, quest.name, ["Home", "Quests"]);
    await openPage(page, `/quests/${quest.id}?section=members`);
    const leave = page.getByRole("button", { name: QUEST_MEMBERS_COPY.leave });
    await click(leave);
    const question = page.getByRole("alertdialog", {
      name: QUEST_MEMBERS_COPY.leave,
    });
    await click(
      question.getByRole("button", { name: QUEST_MEMBERS_COPY.leaveCancel }),
    );
    await expect(question).toBeHidden();
    await expect(leave).toBeFocused();
    await click(leave);
    await click(
      question.getByRole("button", {
        name: QUEST_MEMBERS_COPY.leaveConfirmButton,
      }),
    );
    await expect(page).toHaveURL("/");

    await revisit(page, "back");

    await expect(page).toHaveURL(`/quests/${quest.id}`);
    await expect(
      page.getByRole("heading", { name: PROBLEMS_COPY.notFoundHeading }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: quest.name }),
    ).toHaveCount(0);
  });
});

test.describe("use_case_timer_return_to_setup", () => {
  test("Back from a timer offers its lengths, and Forward returns to the same timer", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page }) => {
    await logIn(page, account);
    await click(page.getByRole("link", { name: "Timer", exact: true }));
    const work = page.getByRole("combobox", { name: "Work for" });
    const rest = page.getByRole("combobox", { name: "Break for" });
    await select(work, { label: "25 minutes" });
    await select(rest, { label: "15 minutes" });
    await click(page.getByRole("button", { name: "Start", exact: true }));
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
  test("Back after signing out shows nothing of the account", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    const quest = await testData.quest("Private garden");
    await logIn(page, account);
    await openPage(page, `/quests/${quest.id}`);
    await expectTrail(page, quest.name, ["Home", "Quests"]);
    await openPage(page, "/settings#security");
    const signOut = page.getByRole("button", {
      exact: true,
      name: ACCOUNT_COPY.signOut,
    });
    await click(signOut);
    await expect(page).toHaveURL(SIGN_IN_PAGE);

    // Each Back lands before the next: Settings, signed out, sends the
    // browser on to sign in.
    await revisit(page, "back");
    await expect(page).toHaveURL(SIGN_IN_PAGE);
    await settled(page, {
      title: LOGIN_COPY.title,
      destination: page.getByRole("button", {
        name: LOGIN_COPY.send,
        exact: true,
      }),
    });
    await revisit(page, "back");

    await expect(page.getByText(quest.name)).toHaveCount(0);
    await expect(page).toHaveURL(SIGN_IN_PAGE);
  });
});

test.describe("use_case_new_quest", () => {
  test("Back from a new quest returns to Quests with it listed once and the dialog closed", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page }) => {
    await logIn(page, account);
    await click(page.getByRole("link", { name: "Quests", exact: true }));
    const open = page.getByRole("button", {
      name: NEW_QUEST_COPY.open,
      exact: true,
    });
    await click(open);
    const dialog = page.getByRole("dialog", { name: NEW_QUEST_COPY.title });
    await fill(
      dialog.getByRole("textbox", {
        name: NEW_QUEST_COPY.nameLabel,
        exact: true,
      }),
      "Pottery",
    );
    await click(dialog.getByRole("button", { name: NEW_QUEST_COPY.start }));
    await expect(page).toHaveURL(QUEST_PAGE);
    await expectTrail(page, "Pottery", ["Home", "Quests"]);

    await revisit(page, "back");

    await expect(page).toHaveURL("/quests");
    await expect(dialog).toHaveCount(0);
    await expect(
      listedQuests(page).getByRole("link", { name: "Pottery", exact: true }),
    ).toHaveCount(1);
  });
});

test.describe("use_case_rename_quest", () => {
  test("Back to Quests after renaming a quest lists it by its new name", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    await testData.quest("Garden");
    await logIn(page, account);
    await openFromQuests(page, "Garden");
    const rename = page.getByRole("button", { name: QUEST_COPY.rename });
    await click(rename);
    await fill(
      page.getByRole("textbox", { name: QUEST_COPY.titleLabel }),
      "Vegetable garden",
    );
    await click(page.getByRole("button", { name: QUEST_COPY.saveTitle }));
    await expect(page.getByText(QUEST_COPY.titleSaved)).toBeVisible();

    await revisit(page, "back");

    await expect(page).toHaveURL("/quests");
    await expect(
      listedQuests(page).getByRole("link", { name: "Vegetable garden" }),
    ).toBeVisible();
    await expect(
      listedQuests(page).getByRole("link", { name: "Garden", exact: true }),
    ).toHaveCount(0);
  });
});

test.describe("use_case_change_quest_status", () => {
  test("Back to Quests after completing a quest lists it under Completed, not Active", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    await testData.quest("Garden");
    await logIn(page, account);
    await openFromQuests(page, "Garden");
    const complete = page.getByRole("button", {
      name: QUEST_STATUS_COPY.complete,
      exact: true,
    });
    await click(complete);
    await expect(
      page.getByText(QUEST_STATUS_COPY.saved.completed),
    ).toBeVisible();

    await revisit(page, "back");

    await expect(page).toHaveURL("/quests");
    await expect(page.getByRole("tab", { name: ACTIVE_TAB })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(
      listedQuests(page).getByRole("link", { name: "Garden", exact: true }),
    ).toHaveCount(0);
    await click(page.getByRole("tab", { name: COMPLETED_TAB }));
    await expect(
      listedQuests(page).getByRole("link", { name: "Garden", exact: true }),
    ).toBeVisible();
  });
});

test.describe("use_case_open_missing_page", () => {
  test("Back from a missing quest brings Quests back whole", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page, testData }) => {
    await testData.quest("Garden");
    await logIn(page, account);
    await click(page.getByRole("link", { name: "Quests", exact: true }));
    await expectTrail(page, "Quests", ["Home"]);
    const response = await openPage(page, "/quests/no-such-quest");
    expect(response?.status()).toBe(HTTP_STATUS.ok);
    await expect(
      page.getByRole("heading", { name: PROBLEMS_COPY.notFoundHeading }),
    ).toBeVisible();

    await revisit(page, "back");

    await expectTrail(page, "Quests", ["Home"]);
    await expect(
      page.getByRole("heading", { name: PROBLEMS_COPY.notFoundHeading }),
    ).toHaveCount(0);
    await expect(
      listedQuests(page).getByRole("link", { name: "Garden", exact: true }),
    ).toBeVisible();
  });
});

test.describe("use_case_see_icon_credit", () => {
  test("Back from Credits brings Home's header back with the page", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page }) => {
    await logIn(page, account);
    const panelButton = page.getByRole("button", {
      name: SITE_PANEL_COPY.title,
    });
    await click(panelButton);
    await click(
      page.getByRole("link", { name: CREDITS_COPY.panelLink, exact: true }),
    );
    await expect(page).toHaveURL("/credits");
    const credits = page.getByRole("heading", {
      level: 1,
      name: CREDITS_COPY.heading,
    });
    await expect(credits).toBeVisible();

    await revisit(page, "back");

    await expectTrail(page, HOME_COPY.heading, []);
    await expect(credits).toHaveCount(0);
    await revisit(page, "forward");
    await expect(credits).toBeVisible();
    await expect(trailHeading(page)).toHaveCount(0);
  });
});
