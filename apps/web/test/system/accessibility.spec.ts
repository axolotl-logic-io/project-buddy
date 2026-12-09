import { expect, type Locator, type Page } from "@playwright/test";
import { saveUserName, type User } from "@/accounts/users-store.ts";
import { writeListContents } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import type { Quest } from "@/quests/store.ts";
import { changeRiteAvailability, OWN_RITE_ID } from "@/rites/rite-store.ts";
import { THEME_MODES } from "@/themes/themes.ts";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { CREDITS_COPY } from "@/ui/copy/credits.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { LOGIN_COPY } from "@/ui/copy/login.ts";
import { PROFILE_COPY } from "@/ui/copy/profile.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { NEW_QUEST_COPY, QUEST_COPY, QUESTS_COPY } from "@/ui/copy/quests.ts";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";
import { SETTINGS_COPY } from "@/ui/copy/settings.ts";
import { SIGNUP_COPY } from "@/ui/copy/signup.ts";
import { pageTitle, SITE_COPY } from "@/ui/copy/site.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { questPanel } from "../support/parts/quest-panel/playwright.ts";
import { quickAdd } from "../support/parts/quick-add/playwright.ts";
import { sitePanel } from "../support/parts/site-panel/playwright.ts";
import { timerPreferences } from "../support/parts/timer-preferences/playwright.ts";
import { test } from "../support/playwright/accessibility-fixtures.ts";
import { scanAccessibility } from "../support/playwright/accessibility-scan.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import {
  click,
  fill,
  open,
  type PageReadiness,
  settled,
  whenHydrated,
} from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";
import { holdPageResponse } from "./hold-page-response.ts";

// The Activity Log's table of today, by its heading.
const TODAY_TABLE = /^Today/u;

const PHONE_WIDTH = 320;
const VIEWPORTS: readonly { width: number; height: number }[] = [
  { width: 1280, height: 720 },
  { width: PHONE_WIDTH, height: 720 },
];
const SIGNUP_REQUEST = /\/signup(?:\?|$)/u;
const TASKS_SECTION = /^Tasks/u;
async function expectNoAccessibilityViolations(
  page: Page,
  state: string,
  readiness?: PageReadiness,
): Promise<void> {
  await test.step(`Audit: ${state}`, async () => {
    const problems = await scanAccessibility(page, readiness);
    expect.soft(problems, `${page.url()} — ${state}`).toStrictEqual([]);
  });
}

// Checks that what was open, such as a dialog that animates out or a side
// panel that slides out, has gone, once its motion has ended: checked before
// then, it is still there, and the check waits again.
async function expectClosed(page: Page, gone: Locator): Promise<void> {
  await settled(page);
  await expect(gone).toBeHidden();
}

async function openQuestForAudit(
  page: Page,
  account: User,
  testData: TestData,
  recurring = false,
): Promise<Quest> {
  const quest = await testData.quest("Garden");
  const task = await testData.task(quest, "Order seeds");
  if (recurring) {
    const tasks = (await readLists(account.id, quest.id)).at(0);
    if (tasks === undefined) {
      throw new Error("Garden has no Tasks list");
    }
    await writeListContents(account.id, quest.id, tasks.id, {
      kind: "recurring",
      cadence: "daily",
      id: task.id,
    });
  }
  await testData.rite("Morning pages");
  await logIn(page, account, `/quests/${quest.id}`);
  await expect(
    page.getByRole(...named("list", LISTS_COPY.types.task)),
  ).toBeVisible();
  await expect(
    page.getByRole(...named("heading", quest.name, { level: 1 })),
  ).toBeVisible();
  return quest;
}

test.describe("use_case_accessible_pages", () => {
  for (const mode of THEME_MODES) {
    for (const viewport of VIEWPORTS) {
      test.describe(`${mode} at ${viewport.width} px`, () => {
        test.use({ viewport, themeMode: mode });

        for (const [path, title] of [
          ["/login", LOGIN_COPY.title],
          ["/signup", SIGNUP_COPY.title],
        ] as const) {
          test(`${path} and its email error`, async ({ page }) => {
            await open(page, path);
            const email = page.getByRole(
              ...named("textbox", LOGIN_COPY.emailLabel),
            );
            await expect(email).toBeVisible();
            await expectNoAccessibilityViolations(page, "Email request", {
              title,
            });
            // The browser accepts this address. The site's validator requires
            // a domain suffix, so the form shows its own inline error.
            await fill(email, "reader@example");
            await click(page.getByRole(...named("button", LOGIN_COPY.send)));
            await expect(page.getByText(LOGIN_COPY.needsEmail)).toBeVisible();
            await expectNoAccessibilityViolations(page, "Invalid email");
          });
        }

        test("sign-in page while sign-up is loading", async ({ page }) => {
          const band = page.getByRole(
            ...named("region", SITE_COPY.breadcrumbs),
          );
          await holdPageResponse(
            page,
            SIGNUP_REQUEST,
            async ({ start: startNavigation }) => {
              await open(page, "/login");
              const signUp = page.getByRole(
                ...named("link", LOGIN_COPY.signUpLink),
              );
              await whenHydrated(signUp);
              // The sign-in header streams and hydrates on its own, after the
              // rest of the page. A page change that starts before then keeps
              // it from hydrating until the new page comes, so the audit would
              // wait for it, and the band it checks would be the header's
              // loading stand-in. The page settles before it changes.
              await settled(page);
              await startNavigation(() => click(signUp, { state: "pending" }));
              await expect(band).toHaveAttribute("aria-busy", "true");
              await expect(band.getByRole("status")).toHaveText(
                SITE_COPY.loading,
              );
              await expectNoAccessibilityViolations(
                page,
                "Page change in progress",
                {
                  title: LOGIN_COPY.title,
                },
              );
            },
          );
          await expect(page.getByText(SIGNUP_COPY.intro)).toBeVisible();
          await expect(band).not.toHaveAttribute("aria-busy");
        });

        test("the Credits page", async ({ page }) => {
          await open(page, "/credits");
          await expect(
            page.getByRole(...named("heading", CREDITS_COPY.heading)),
          ).toBeVisible();
          await expectNoAccessibilityViolations(page, "Credits", {
            title: CREDITS_COPY.title,
          });
          await sitePanel.open(page);
          await expectNoAccessibilityViolations(page, "Site panel open");
        });

        test("the Home page", async ({ account, page, testData }) => {
          const quest = await testData.quest("Garden");
          await testData.task(quest, "Order seeds");
          const water = await testData.task(quest, "Water plants");
          const tasks = (await readLists(account.id, quest.id)).at(0);
          requireTestCondition(tasks !== undefined, "Garden has no Tasks list");
          await writeListContents(account.id, quest.id, tasks.id, {
            kind: "recurring",
            cadence: "daily",
            id: water.id,
          });
          await logIn(page, account);
          await expect(
            page.getByRole(...named("heading", HOME_COPY.heading)),
          ).toBeVisible();
          await expectNoAccessibilityViolations(
            page,
            "Home with an open task",
            {
              title: HOME_COPY.title,
            },
          );
          await click(page.getByRole(...named("link", FIGHTS_COPY.badlands)));
          // The Badlands header streams independently of the monster list.
          await expect(
            page.getByRole(
              ...named("heading", FIGHTS_COPY.badlands, { level: 1 }),
            ),
          ).toBeVisible();
          await expectNoAccessibilityViolations(
            page,
            "Badlands with no fight",
            {
              title: pageTitle(FIGHTS_COPY.badlands),
              destination: page.getByRole(
                ...named("region", FIGHTS_COPY.withinReach),
              ),
            },
          );
          await click(
            page.getByRole(
              ...named("button", FIGHTS_COPY.fightMonster("Snooze Imp")),
            ),
          );
          await expectNoAccessibilityViolations(
            page,
            "Badlands with a Badlands fight",
            {
              title: pageTitle(FIGHTS_COPY.badlands),
              destination: page.getByRole(
                ...named("link", FIGHTS_COPY.fightOnHome),
              ),
            },
          );
          await click(
            page.getByRole(...named("link", FIGHTS_COPY.fightOnHome)),
          );
          await expectNoAccessibilityViolations(
            page,
            "Home with a Fight card",
            {
              title: HOME_COPY.title,
              destination: page.getByRole(
                ...named("meter", "Snooze Imp’s hit points"),
              ),
            },
          );
          const panel = await sitePanel.open(page);
          await expectNoAccessibilityViolations(page, "Site panel open");
          const add = await quickAdd.open(page, panel);
          await expect(quickAdd.text(add)).toBeVisible();
          await expectNoAccessibilityViolations(page, "Quick Add");
          await click(quickAdd.submitButton(add));
          await expect(
            add.getByText(QUICK_ADD_COPY.problem("empty")),
          ).toBeVisible();
          await expectNoAccessibilityViolations(
            page,
            "Quick Add with empty text",
          );
        });

        test("the Quests page and New quest dialog", async ({
          account,
          page,
          testData,
        }) => {
          const quest = await testData.quest("Garden");
          await testData.task(quest, "Water the seedlings");
          await logIn(page, account, "/quests");
          await expect(
            page.getByRole(...named("link", "Garden")),
          ).toBeVisible();
          await expectNoAccessibilityViolations(page, "Quests", {
            title: QUESTS_COPY.title,
          });
          await click(page.getByRole(...named("button", NEW_QUEST_COPY.open)));
          const dialog = page.getByRole(
            ...named("dialog", NEW_QUEST_COPY.title),
          );
          await expect(dialog).toBeVisible();
          await expectNoAccessibilityViolations(page, "New quest dialog");
          await click(
            dialog.getByRole(...named("button", NEW_QUEST_COPY.next)),
          );
          const details = page.getByRole(
            ...named(
              "dialog",
              NEW_QUEST_COPY.detailsTitle(
                NEW_QUEST_COPY.templates.starter.name,
              ),
            ),
          );
          await fill(
            details.getByRole(...named("textbox", NEW_QUEST_COPY.nameLabel)),
            " ",
          );
          await click(
            details.getByRole(...named("button", NEW_QUEST_COPY.start)),
          );
          await expect(details.getByText(QUESTS_COPY.needsName)).toBeVisible();
          await expectNoAccessibilityViolations(
            page,
            "New quest without a name",
          );
        });

        test("the quest Overview and its controls", async ({
          account,
          page,
          testData,
        }) => {
          await openQuestForAudit(page, account, testData);
          await expectNoAccessibilityViolations(page, "Quest Overview", {
            title: SITE_COPY.name,
          });

          const riteButton = page.getByRole(
            ...named("button", QUEST_OVERVIEW_COPY.performRiteOn("Tasks")),
          );
          await click(riteButton);
          const rite = page.getByRole(
            ...named("dialog", QUEST_OVERVIEW_COPY.performRite),
          );
          await expect(rite).toBeVisible();
          await expectNoAccessibilityViolations(page, "Perform a rite dialog");
          await click(
            rite.getByRole(...named("button", QUEST_OVERVIEW_COPY.rite.cancel)),
          );
          await expectClosed(page, rite);

          const actions = page.getByRole(
            ...named("button", LISTS_COPY.actions("task")),
          );
          await click(actions);
          const menu = page.getByRole("menu");
          await expect(menu).toBeVisible();
          await expectNoAccessibilityViolations(page, "Task actions menu");
          await click(
            menu.getByRole(
              ...named("menuitem", LISTS_COPY.splitListItem("task")),
            ),
          );
          const split = page.getByRole(
            ...named("dialog", LISTS_COPY.splitListItem("task")),
          );
          await expect(split).toBeVisible();
          await expectNoAccessibilityViolations(page, "Split task dialog");
          await click(
            split.getByRole(
              ...named("button", LISTS_COPY.split("task").cancel),
            ),
          );
          await expectClosed(page, split);
        });

        test("task forms on the quest Overview", async ({
          account,
          page,
          testData,
        }) => {
          await openQuestForAudit(page, account, testData);
          const row = page
            .getByRole("listitem")
            .filter({ hasText: "Order seeds" });
          await click(
            row.getByRole(...named("button", LISTS_COPY.actions("task"))),
          );
          await click(
            page.getByRole(
              ...named("menuitem", LISTS_COPY.editListItem("task")),
            ),
          );
          const editor = page.getByRole(
            ...named("dialog", LISTS_COPY.editListItem("task")),
          );
          await expect(editor).toBeVisible();
          await expectNoAccessibilityViolations(page, "Task edit form", {
            title: SITE_COPY.name,
          });
          await fill(editor.getByRole("textbox"), "");
          await click(
            editor.getByRole(...named("button", LISTS_COPY.saveEdit)),
          );
          await expect(
            editor.getByText(LISTS_COPY.changeProblems["invalid-text"]),
          ).toBeVisible();
          await expectNoAccessibilityViolations(page, "Task edit error");
          await click(
            editor.getByRole(...named("button", LISTS_COPY.cancelEdit)),
          );
          await expect(editor).toBeHidden();

          const addLabel = QUEST_OVERVIEW_COPY.addTo("task", "Tasks");
          await click(page.getByRole(...named("button", addLabel)));
          const add = page.getByRole(...named("dialog", addLabel));
          await expect(add).toBeVisible();
          await expectNoAccessibilityViolations(page, "Task add dialog");
          await click(
            add.getByRole(...named("button", QUEST_OVERVIEW_COPY.adder.add)),
          );
          await expect(
            add.getByText(LISTS_COPY.changeProblems["invalid-text"]),
          ).toBeVisible();
          await expectNoAccessibilityViolations(page, "Task add error");
          await click(
            add.getByRole(...named("button", QUEST_OVERVIEW_COPY.adder.cancel)),
          );
          await expect(add).toBeHidden();
        });

        test("the quest title, quest panel and List settings", async ({
          account,
          page,
          testData,
        }) => {
          const quest = await openQuestForAudit(page, account, testData, true);
          await click(page.getByRole(...named("button", QUEST_COPY.rename)));
          const rename = page.getByRole(
            ...named("dialog", QUEST_COPY.titleLabel),
          );
          await expect(rename).toBeVisible();
          await expectNoAccessibilityViolations(page, "Quest title editor", {
            title: SITE_COPY.name,
          });
          await fill(
            rename.getByRole(...named("textbox", QUEST_COPY.titleLabel)),
            "",
          );
          await click(
            rename.getByRole(...named("button", QUEST_COPY.saveTitle)),
          );
          await expect(rename.getByText(QUESTS_COPY.needsName)).toBeVisible();
          await expectNoAccessibilityViolations(page, "Quest title error");
          await click(
            rename.getByRole(...named("button", QUEST_COPY.cancelTitle)),
          );
          await expectClosed(page, rename);

          await questPanel.open(page, {
            docked: viewport.width !== PHONE_WIDTH,
          });
          await expectNoAccessibilityViolations(page, "Quest panel open");
          await questPanel.show(page, "fight");
          await click(page.getByRole(...named("link", FIGHTS_COPY.choose)));
          await expectNoAccessibilityViolations(page, "Badlands for a quest", {
            title: pageTitle(FIGHTS_COPY.badlands),
            destination: page
              .getByRole(...named("navigation", SITE_COPY.breadcrumbs))
              .getByRole(...named("link", quest.name)),
          });
          await click(
            page
              .getByRole(...named("navigation", SITE_COPY.breadcrumbs))
              .getByRole(...named("link", quest.name)),
          );
          await expect(
            page.getByRole(...named("region", TASKS_SECTION)),
          ).toBeVisible();

          await click(
            page
              .getByRole(...named("region", TASKS_SECTION))
              .getByRole(...named("link", TASKS_SECTION)),
          );
          await click(page.getByRole(...named("button", LISTS_COPY.settings)));
          const settings = page.getByRole(
            ...named("dialog", LISTS_COPY.settings),
          );
          await expect(
            settings.getByRole(...named("form", LISTS_COPY.settings)),
          ).toBeVisible();
          await expectNoAccessibilityViolations(page, "List settings", {
            destination: settings,
            title: SITE_COPY.name,
          });
        });

        test("the Grimoire", async ({ account, page, testData }) => {
          const rite = await testData.rite("Morning pages");
          await logIn(page, account, "/grimoire");
          await expect(
            page.getByRole(...named("link", rite.name)),
          ).toBeVisible();
          await expectNoAccessibilityViolations(page, "Grimoire", {
            title: GRIMOIRE_COPY.title,
          });
          await click(page.getByRole(...named("link", GRIMOIRE_COPY.create)));
          const name = page.getByRole(...named("textbox", GRIMOIRE_COPY.name));
          await expect(name).toBeVisible();
          await expectNoAccessibilityViolations(page, "New rite form", {
            title: SITE_COPY.name,
            destination: page.getByRole(
              ...named("heading", GRIMOIRE_COPY.create, { level: 1 }),
            ),
          });
        });

        test("a rite and its edit form", async ({
          account,
          page,
          testData,
        }) => {
          const rite = await testData.rite("Morning pages");
          await logIn(page, account, `/grimoire/${rite.id}`);
          const name = page.getByRole(...named("textbox", GRIMOIRE_COPY.name));
          await expect(name).toHaveValue(rite.name);
          await expectNoAccessibilityViolations(page, "Own rite editor", {
            title: SITE_COPY.name,
            destination: page.getByRole(
              ...named("heading", rite.name, { level: 1 }),
            ),
          });
          await fill(name, "");
          await click(page.getByRole(...named("button", GRIMOIRE_COPY.save)));
          await expect(page.getByText(GRIMOIRE_COPY.invalidName)).toBeVisible();
          await expectNoAccessibilityViolations(page, "Rite name error");

          const forgotten = await testData.rite("Evening pages");
          expect(
            await changeRiteAvailability(
              account.id,
              OWN_RITE_ID.parse(forgotten.id),
              "forget",
            ),
          ).toBe(true);
          await open(page, `/grimoire/${forgotten.id}`);
          await expect(
            page.getByText(GRIMOIRE_COPY.sources.forgotten, { exact: true }),
          ).toBeVisible();
          await expectNoAccessibilityViolations(page, "Forgotten rite", {
            title: SITE_COPY.name,
            destination: page.getByRole(
              ...named("heading", forgotten.name, { level: 1 }),
            ),
          });
          await click(page.getByRole(...named("button", GRIMOIRE_COPY.delete)));
          await expect(
            page.getByRole(
              ...named(
                "alertdialog",
                GRIMOIRE_COPY.confirmDelete(forgotten.name),
              ),
            ),
          ).toBeVisible();
          await expectNoAccessibilityViolations(
            page,
            "Delete forgotten rite confirmation",
          );
        });

        test("the Timer", async ({ account, page }) => {
          await logIn(page, account, "/timer");
          const start = page.getByRole(...named("button", TIMER_COPY.start));
          await expect(start).toBeVisible();
          await expectNoAccessibilityViolations(page, "Timer setup", {
            title: TIMER_COPY.title,
          });
          await click(start);
          await expect(
            page.getByRole(...named("region", TIMER_COPY.displayLabel)),
          ).toBeVisible();
          await expectNoAccessibilityViolations(page, "Running timer", {
            title: TIMER_COPY.runningTitle,
          });
          await timerPreferences.open(page);
          await expectNoAccessibilityViolations(page, "Timer preferences");
        });

        test("the Profile page and its name editor", async ({
          account,
          page,
        }) => {
          await saveUserName(account.id, "River");
          await logIn(page, account, "/profile");
          const rename = page.getByRole(
            ...named("button", ACCOUNT_COPY.rename),
          );
          await expect(rename).toBeVisible();
          await expectNoAccessibilityViolations(page, "Profile", {
            title: PROFILE_COPY.title,
          });
          await click(rename);
          const name = page.getByRole(
            ...named("textbox", ACCOUNT_COPY.nameLabel),
          );
          await expect(name).toBeVisible();
          await expectNoAccessibilityViolations(page, "Profile name editor");
          await fill(name, "{name}");
          await click(
            page.getByRole(...named("button", ACCOUNT_COPY.saveName)),
          );
          await expect(page.getByText(ACCOUNT_COPY.nameBraces)).toBeVisible();
          await expectNoAccessibilityViolations(page, "Profile name error");
        });

        test("the Activity Log", async ({ account, page }) => {
          await logIn(page, account, "/activity-log");
          await expect(
            page.getByRole(...named("table", TODAY_TABLE)),
          ).toBeVisible();
          await expectNoAccessibilityViolations(page, "Activity Log", {
            title: ACTIVITY_LOG_COPY.title,
          });
        });

        test("the Settings page and sign-out confirmation", async ({
          account,
          page,
        }) => {
          await logIn(page, account, "/settings");
          const signOut = page.getByRole(
            ...named("button", ACCOUNT_COPY.signOutEverywhere),
          );
          await expect(signOut).toBeVisible();
          await expectNoAccessibilityViolations(page, "Settings", {
            title: SETTINGS_COPY.title,
          });
          await click(signOut);
          await expect(
            page.getByRole(
              ...named("alertdialog", ACCOUNT_COPY.signOutEverywhereTitle),
            ),
          ).toBeVisible();
          await expectNoAccessibilityViolations(
            page,
            "Sign out everywhere confirmation",
          );
        });
      });
    }
  }
});
