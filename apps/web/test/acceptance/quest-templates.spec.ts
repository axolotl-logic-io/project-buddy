// Issue #1325's scenarios through the built site. The sign-up scenario
// for Life is in life-dates-list.spec.ts.

import { expect, type Locator, type Page } from "@playwright/test";
import { readExperience } from "@/experience/experience-store.ts";
import { parseQuestId } from "@/ids.ts";
import { readListItemsNow } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import { listQuests } from "@/quests/store.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { QUEST_SIDEBAR_COPY } from "@/ui/copy/quest-sidebar.ts";
import { NEW_QUEST_COPY, QUESTS_COPY } from "@/ui/copy/quests.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import { check, click, fill, press } from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";

const QUEST_PATH = /\/quests\/[^/]+$/u;
const TASKS_HEADING = /^Tasks\b/u;
const STARTER = "Starter";
const BLANK = "Blank";
const CHECK_OFF_EXPERIENCE = 3;

async function openNewQuest(page: Page): Promise<Locator> {
  await click(page.getByRole(...named("button", NEW_QUEST_COPY.open)));
  return page.getByRole(...named("dialog", NEW_QUEST_COPY.title));
}

function template(dialog: Locator, name: string): Locator {
  return dialog
    .getByRole(...named("radiogroup", NEW_QUEST_COPY.templateLegend))
    .getByRole(...named("radio", name));
}

async function next(
  page: Page,
  choice: Locator,
  name: string,
): Promise<Locator> {
  await click(choice.getByRole(...named("button", NEW_QUEST_COPY.next)));
  return page.getByRole(...named("dialog", NEW_QUEST_COPY.detailsTitle(name)));
}

function nameField(details: Locator): Locator {
  return details.getByRole(...named("textbox", NEW_QUEST_COPY.nameLabel));
}

function whyField(details: Locator): Locator {
  return details.getByRole(...named("textbox", QUESTS_COPY.motivationLabel));
}

async function start(details: Locator): Promise<void> {
  await click(details.getByRole(...named("button", NEW_QUEST_COPY.start)));
}

function addBox(page: Page): Locator {
  return page.getByRole(...named("form", QUEST_OVERVIEW_COPY.addBox.label));
}

function taskRow(page: Page, text: string): Locator {
  return page
    .getByRole(...named("region", TASKS_HEADING))
    .getByRole("listitem")
    .filter({ hasText: text });
}

test.describe("use_case_new_quest", () => {
  test("the dialog offers Starter first and chooses it", async ({
    account,
    page,
  }) => {
    await logIn(page, account, "/quests");
    const choice = await openNewQuest(page);
    const radios = choice.getByRole("radio");

    await expect(radios).toHaveCount(2);
    await expect(choice).toMatchAriaSnapshot(`
      - radiogroup "Quest template":
        - radio "Starter" [checked]
        - radio "Blank"
    `);
    await expect(template(choice, STARTER)).toBeChecked();
  });

  test("a Starter quest supplies its lists, tasks and next task", async ({
    account,
    page,
  }) => {
    await logIn(page, account, "/quests");
    const details = await next(page, await openNewQuest(page), STARTER);
    await fill(nameField(details), "Thesis");
    await start(details);

    const box = addBox(page);
    await expect(
      box.getByRole(...named("radio", LISTS_COPY.types.task)),
    ).toBeChecked();
    await expect(
      taskRow(page, "Add a task").getByRole(
        ...named("img", QUEST_SIDEBAR_COPY.nextTask),
      ),
    ).toBeVisible();

    const questId = parseQuestId(
      new URL(page.url()).pathname.split("/").at(-1) ?? "",
    );
    requireTestCondition(questId !== undefined, "The quest did not open");
    const lists = await readLists(account.id, questId);
    expect(lists.map(({ name, type }) => [name, type])).toStrictEqual([
      ["Tasks", "task"],
      ["Ideas", "plain"],
      ["Dates", "date"],
    ]);
    const [tasks, ideas, dates] = lists;
    requireTestCondition(
      tasks !== undefined && ideas !== undefined && dates !== undefined,
      "Starter has missing lists",
    );
    const items = await readListItemsNow(account.id, questId, tasks.id);
    expect(
      items.map(({ text, taskNumber, checkedOff, recurring }) => ({
        text,
        taskNumber,
        checkedOff,
        recurring,
      })),
    ).toStrictEqual([
      {
        text: "Add a task",
        taskNumber: 1,
        checkedOff: false,
        recurring: false,
      },
      {
        text: "Add an idea",
        taskNumber: 2,
        checkedOff: false,
        recurring: false,
      },
      {
        text: "Add a date",
        taskNumber: 3,
        checkedOff: false,
        recurring: false,
      },
    ]);
    await expect(
      readListItemsNow(account.id, questId, ideas.id),
    ).resolves.toStrictEqual([]);
    await expect(
      readListItemsNow(account.id, questId, dates.id),
    ).resolves.toStrictEqual([]);

    await fill(box.getByRole("searchbox"), "Outline the chapter");
    await click(
      box.getByRole(...named("button", QUEST_OVERVIEW_COPY.addBox.add)),
    );
    const added = taskRow(page, "Outline the chapter");
    await click(
      added.getByRole(...named("button", LISTS_COPY.actions("task"))),
    );
    await expect(page.getByRole("menu").getByText("Task #4")).toBeVisible();
  });

  test("starting tasks earn experience when checked off", async ({
    account,
    page,
  }) => {
    await logIn(page, account, "/quests");
    expect((await readExperience(account.id)).experience).toBe(0);
    const details = await next(page, await openNewQuest(page), STARTER);
    await fill(nameField(details), "Thesis");
    await start(details);
    const first = taskRow(page, "Add a task");
    const checkOff = first.getByRole(...named("checkbox", LISTS_COPY.checkOff));
    await expect(checkOff).toBeVisible();

    expect((await readExperience(account.id)).experience).toBe(0);
    await click(checkOff);

    await expect(first).toHaveCount(0);
    await expect
      .poll(async () => (await readExperience(account.id)).experience)
      .toBe(CHECK_OFF_EXPERIENCE);
  });

  test("a Blank quest starts without lists and points to New list", async ({
    account,
    page,
  }) => {
    await logIn(page, account, "/quests");
    const choice = await openNewQuest(page);
    await check(template(choice, BLANK));
    const details = await next(page, choice, BLANK);
    await fill(nameField(details), "Garden");
    await start(details);

    await expect(page).toHaveURL(QUEST_PATH);
    const box = addBox(page);
    await expect(box.getByRole("radio")).toHaveCount(0);
    await expect(
      box.getByRole(
        ...named("searchbox", QUEST_OVERVIEW_COPY.addBox.searchOnly),
      ),
    ).toBeVisible();
    await expect(
      box.getByRole(...named("button", QUEST_OVERVIEW_COPY.addBox.newList)),
    ).toBeVisible();
    await expect(
      box.getByText(QUEST_OVERVIEW_COPY.addBox.noList),
    ).toBeVisible();
  });

  test("going Back keeps the template, name and Why", async ({
    account,
    page,
  }) => {
    await logIn(page, account, "/quests");
    const choice = await openNewQuest(page);
    await check(template(choice, BLANK));
    const details = await next(page, choice, BLANK);
    await fill(nameField(details), "Garden");
    await fill(whyField(details), "Grow herbs.");
    await click(details.getByRole(...named("button", NEW_QUEST_COPY.back)));

    await expect(template(choice, BLANK)).toBeChecked();
    await expect(template(choice, BLANK)).toBeFocused();
    await next(page, choice, BLANK);
    await expect(nameField(details)).toHaveValue("Garden");
    await expect(whyField(details)).toHaveValue("Grow herbs.");
  });

  test("cancelling makes nothing and a fresh dialog selects Starter", async ({
    account,
    page,
  }) => {
    await logIn(page, account, "/quests");
    const choice = await openNewQuest(page);
    const details = await next(page, choice, STARTER);
    await fill(nameField(details), "Garden");
    await press(page, "Escape");

    await expect(details).toHaveCount(0);
    await expect(page).toHaveURL("/quests");
    expect(
      (await listQuests(account.id)).filter(({ life }) => !life),
    ).toStrictEqual([]);
    await openNewQuest(page);
    await expect(template(choice, STARTER)).toBeChecked();
  });

  test("a refused name keeps Blank and lets the user start it", async ({
    account,
    page,
  }) => {
    await logIn(page, account, "/quests");
    const choice = await openNewQuest(page);
    await check(template(choice, BLANK));
    const details = await next(page, choice, BLANK);
    await fill(whyField(details), "Grow herbs.");
    await start(details);

    await expect(details.getByRole("alert")).toHaveText(QUESTS_COPY.needsName);
    await expect(whyField(details)).toHaveValue("Grow herbs.");
    await fill(nameField(details), "Garden");
    await start(details);
    await expect(
      addBox(page).getByText(QUEST_OVERVIEW_COPY.addBox.noList),
    ).toBeVisible();
  });

  test("an unknown template is refused without starting a quest", async ({
    account,
    page,
  }) => {
    await logIn(page, account, "/quests");
    const details = await next(page, await openNewQuest(page), STARTER);
    await fill(nameField(details), "Garden");
    await page.route("**/quests", async (route) => {
      const request = route.request();
      const postData = request.postData();
      if (request.method() !== "POST" || postData === null) {
        await route.fallback();
        return;
      }
      await route.continue({
        postData: postData.replace(
          '"templateId":"starter"',
          '"templateId":"unknown"',
        ),
      });
    });
    await start(details);

    await expect(details.getByRole("alert")).toHaveText(
      NEW_QUEST_COPY.invalidTemplate,
    );
    await expect(page).toHaveURL("/quests");
    expect(
      (await listQuests(account.id)).filter(({ life }) => !life),
    ).toStrictEqual([]);
  });
});
