// The scenarios in issue #1529, through the built site.
import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import { STARTING_TASKS_NAME } from "@/lists/list.ts";
import { writeListContents } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import { ensureLife } from "@/quests/store.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { EDITABLE_LIST_COPY } from "@/ui/copy/editable-list.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { QUESTS_COPY } from "@/ui/copy/quests.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { test as base } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { containing, named } from "../support/stable/named.ts";
import {
  click,
  fill,
  open,
  press,
  select,
  whenHydrated,
} from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";
import { ownLife } from "./life-test-kit.ts";

const PHRASEBOOK = "Buy a Portuguese phrasebook";
const PHRASEBOOK_NUMBER = 4;
const MOVE = LISTS_COPY.move("task");
const ALL_LISTS = new RegExp(`^${QUEST_OVERVIEW_COPY.allLists.title}\\b`, "u");

interface Pages {
  readonly life: string;
  readonly lifeId: string;
  readonly ideasId: string;
  readonly tasks: string;
  readonly ideas: string;
  readonly portuguese: string;
  readonly portugueseTasks: string;
}

const test = base.extend<{ readonly pages: Pages }>({
  pages: async (
    {
      account,
      testData,
    }: { readonly account: User; readonly testData: TestData },
    use: (pages: Pages) => Promise<void>,
  ): Promise<void> => {
    await ensureLife(account.id);
    const life = await ownLife(account.id);
    const portuguese = await testData.quest("Learn Portuguese");
    const [tasks, ideas, dates] = await readLists(account.id, life.id);
    const [portugueseTasks] = await readLists(account.id, portuguese.id);
    requireTestCondition(
      tasks !== undefined &&
        ideas !== undefined &&
        dates !== undefined &&
        portugueseTasks !== undefined,
      "The starting lists are present",
    );
    await ["First task", "Second task", "Third task", PHRASEBOOK].reduce(
      async (previous, text) => {
        await previous;
        await writeListContents(account.id, life.id, tasks.id, {
          kind: "add",
          text,
        });
      },
      Promise.resolve(),
    );
    await [
      "Review flashcards",
      "Listen to the podcast",
      "Chapter 3 exercises",
    ].reduce(async (previous, text) => {
      await previous;
      await testData.task(portuguese, text);
    }, Promise.resolve());
    await writeListContents(account.id, life.id, ideas.id, {
      kind: "add",
      text: "Read more poetry",
    });

    await use({
      life: `/quests/${life.id}`,
      lifeId: life.id,
      ideasId: ideas.id,
      tasks: `/quests/${life.id}?section=${tasks.id}`,
      ideas: `/quests/${life.id}?section=${ideas.id}`,
      portuguese: `/quests/${portuguese.id}`,
      portugueseTasks: `/quests/${portuguese.id}?section=${portugueseTasks.id}`,
    });
  },
});

function task(page: Page): Locator {
  return page.getByRole("listitem").filter({ hasText: PHRASEBOOK });
}

// The row of the list named name in a quest Overview's All lists table.
function listRow(allLists: Locator, name: string): Locator {
  return allLists
    .getByRole("row")
    .filter({ has: allLists.page().getByRole(...named("link", name)) });
}

async function openMenu(page: Page): Promise<Locator> {
  await click(
    task(page).getByRole(...named("button", LISTS_COPY.actions("task"))),
  );
  return page.getByRole("menu");
}

async function chooseMove(page: Page): Promise<Locator> {
  const menu = await openMenu(page);
  await click(menu.getByRole(...named("menuitem", MOVE.menu)));
  return page.getByRole(...named("dialog", MOVE.title));
}

async function moveAcross(page: Page): Promise<void> {
  const dialog = await chooseMove(page);
  await select(
    dialog.getByRole(...named("combobox", LISTS_COPY.fields.quest)),
    {
      label: "Learn Portuguese",
    },
  );
  await expect(
    dialog.getByText(
      LISTS_COPY.newTaskNumber("Learn Portuguese", PHRASEBOOK_NUMBER),
      { exact: true },
    ),
  ).toBeVisible();
  await click(dialog.getByRole(...named("button", MOVE.title)));
  await expect(
    page.getByText(
      LISTS_COPY.movedAcross(
        LISTS_COPY.types.task,
        "Learn Portuguese",
        PHRASEBOOK_NUMBER,
      ),
      {
        exact: true,
      },
    ),
  ).toBeVisible();
}

test.describe("use_case_quest_lists", () => {
  test("every list item menu starts with Edit", async ({
    account,
    page,
    pages,
  }) => {
    await logIn(page, account, pages.tasks);
    const menu = await openMenu(page);
    await expect(menu.getByRole("menuitem")).toHaveText([
      LISTS_COPY.editListItem("task"),
      LISTS_COPY.split("task").title,
      MOVE.menu,
      LISTS_COPY.removeListItem("task"),
    ]);
    await expect(menu.getByRole(...named("menuitem", MOVE.menu))).toBeVisible();
    await expect(menu.getByText("Move to", { exact: false })).toHaveCount(0);
  });

  test("edit opens the task dialog", async ({ account, page, pages }) => {
    await logIn(page, account, pages.tasks);
    const menu = await openMenu(page);
    await click(
      menu.getByRole(...named("menuitem", LISTS_COPY.editListItem("task"))),
    );
    const editor = page
      .getByRole(...named("dialog", LISTS_COPY.editListItem("task")))
      .getByRole("textbox");
    await expect(editor).toHaveValue(PHRASEBOOK);
    await expect(editor).toBeFocused();
  });

  test("the Move dialog starts on this quest", async ({
    account,
    page,
    pages,
  }) => {
    await logIn(page, account, pages.tasks);
    const dialog = await chooseMove(page);
    await expect(
      dialog.getByRole(...named("combobox", LISTS_COPY.fields.quest)),
    ).toHaveValue(LISTS_COPY.thisQuest("Life"));
    const lists = dialog.getByRole(
      ...named("combobox", LISTS_COPY.fields.list),
    );
    await expect(lists).toHaveValue("Ideas");
    await click(lists);
    await expect(
      dialog.getByRole(...named("option", LISTS_COPY.types.task)),
    ).toHaveCount(0);
  });

  test("moving within the quest", async ({ account, page, pages }) => {
    await logIn(page, account, pages.tasks);
    const dialog = await chooseMove(page);
    await click(dialog.getByRole(...named("button", MOVE.title)));
    await expect(
      page.getByText(LISTS_COPY.movedHere("Ideas"), { exact: true }),
    ).toBeVisible();
    await open(page, pages.ideas);
    const ideas = page.getByRole(...named("list", "Ideas"));
    await expect(ideas.getByRole("listitem")).toHaveText(
      ["Read more poetry", PHRASEBOOK].map(containing),
    );
  });

  test("canceling with the button or Escape leaves the list item in place", async ({
    account,
    page,
    pages,
  }) => {
    await logIn(page, account, pages.tasks);
    const dialog = await chooseMove(page);
    await click(dialog.getByRole(...named("button", LISTS_COPY.cancel)));
    await expect(task(page)).toBeVisible();

    await chooseMove(page);
    await press(page, "Escape");
    await expect(dialog).toBeHidden();
    await expect(task(page)).toBeVisible();
    await open(page, pages.ideas);
    await expect(task(page)).toHaveCount(0);
  });

  test("moving to another quest", async ({ account, page, pages }) => {
    await logIn(page, account, pages.tasks);
    await moveAcross(page);
    await expect(task(page)).toHaveCount(0);
    await click(
      page.getByRole(
        ...named("link", LISTS_COPY.openMovedItemList(LISTS_COPY.types.task)),
      ),
    );
    await expect(page).toHaveURL(pages.portugueseTasks);
    const tasks = page.getByRole(...named("list", LISTS_COPY.types.task));
    await expect(tasks.getByRole("listitem")).toHaveText(
      [
        "Review flashcards",
        "Listen to the podcast",
        "Chapter 3 exercises",
        PHRASEBOOK,
      ].map(containing),
    );
    const menu = await openMenu(page);
    await expect(
      menu.getByText(LISTS_COPY.taskNumber(PHRASEBOOK_NUMBER), { exact: true }),
    ).toBeVisible();
  });

  test("a recurring task keeps its repeat in another quest", async ({
    account,
    page,
    pages,
  }) => {
    await logIn(page, account, pages.tasks);
    const menu = await openMenu(page);
    const title = LISTS_COPY.editListItem("task");
    await click(menu.getByRole(...named("menuitem", title)));
    const dialog = page.getByRole(...named("dialog", title));
    await click(dialog.getByRole(...named("button", "Repeat: One-off")));
    await click(page.getByRole(...named("menuitemradio", "Repeat weekly")));
    await click(dialog.getByRole(...named("button", LISTS_COPY.saveEdit)));
    await expect(dialog).toBeHidden();
    await expect(
      task(page).getByRole(...named("img", CADENCE_COPY.repeats("weekly"))),
    ).toBeVisible();
    await click(
      task(page).getByRole(...named("checkbox", LISTS_COPY.checkOff)),
    );
    const checked = task(page).getByRole("checkbox", { checked: true });
    await expect(checked).toBeVisible();
    await moveAcross(page);
    await click(
      page.getByRole(
        ...named("link", LISTS_COPY.openMovedItemList(LISTS_COPY.types.task)),
      ),
    );
    await expect(checked).toBeVisible();
    await expect(
      task(page).getByRole(...named("img", CADENCE_COPY.repeats("weekly"))),
    ).toBeVisible();
  });

  test("undo takes a move back", async ({ account, page, pages }) => {
    await logIn(page, account, pages.tasks);
    await moveAcross(page);
    await click(page.getByRole(...named("button", LISTS_COPY.undo)));
    await expect(task(page)).toBeVisible();
    const menu = await openMenu(page);
    await expect(
      menu.getByText(LISTS_COPY.taskNumber(PHRASEBOOK_NUMBER), { exact: true }),
    ).toBeVisible();
  });

  test("the breadcrumbs name the list", async ({ account, page, pages }) => {
    await logIn(page, account, pages.tasks);
    const breadcrumbs = page.getByRole(
      ...named("navigation", SITE_COPY.breadcrumbs),
    );
    await expect(breadcrumbs.getByRole("link")).toHaveText([
      HOME_COPY.heading,
      QUESTS_COPY.heading,
      "Life",
    ]);
    await expect(
      breadcrumbs.getByRole(...named("link", "Life")),
    ).toHaveAttribute("href", pages.life);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      LISTS_COPY.types.task,
    );
  });
});

test.describe("use_case_list_types", () => {
  test("moving into a Dates list asks for the day", async ({
    account,
    page,
    pages,
  }) => {
    await logIn(page, account, pages.tasks);
    const dialog = await chooseMove(page);
    await select(
      dialog.getByRole(...named("combobox", LISTS_COPY.fields.list)),
      {
        label: "Dates",
      },
    );
    await click(dialog.getByRole(...named("button", MOVE.title)));
    const day = page.getByRole(
      ...named("dialog", LISTS_COPY.chooseMoveDay(LISTS_COPY.types.date)),
    );
    await expect(day).toBeVisible();
    await click(day.getByRole(...named("button", DATES_COPY.dialog.cancel)));
    await expect(task(page)).toBeVisible();
  });
});

test.describe("use_case_move_list", () => {
  test("moving a list to another quest", async ({ account, page, pages }) => {
    await logIn(page, account, pages.ideas);
    await click(page.getByRole(...named("button", LISTS_COPY.settings)));
    await select(
      page.getByRole(...named("combobox", LISTS_COPY.fields.quest)),
      {
        label: "Learn Portuguese",
      },
    );
    await expect(
      page.getByText(
        "Ideas and its 1 imprint will leave Life for Learn Portuguese.",
        { exact: true },
      ),
    ).toBeVisible();
    await click(page.getByRole(...named("button", LISTS_COPY.save)));
    // Learn Portuguese starts with its own Ideas list.
    await expect(
      page.getByText(
        LISTS_COPY.nameTaken({
          questName: "Learn Portuguese",
          listName: "Ideas",
        }),
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      page.getByRole(...named("combobox", LISTS_COPY.fields.quest)),
    ).toHaveValue("Learn Portuguese");
    await expect(
      page.getByRole(...named("textbox", LISTS_COPY.fields.name)),
    ).toHaveValue("Ideas");
    await fill(
      page.getByRole(...named("textbox", LISTS_COPY.fields.name)),
      "Poetry",
    );
    await click(page.getByRole(...named("button", LISTS_COPY.save)));
    const movedList = `${pages.portuguese}?section=${pages.ideasId}`;
    await expect(page).toHaveURL(movedList);
    await expect(
      page
        .getByRole(...named("navigation", SITE_COPY.breadcrumbs))
        .getByRole(...named("link", "Learn Portuguese")),
    ).toHaveAttribute("href", pages.portuguese);
    await expect(
      page.getByRole(
        ...named(
          "button",
          EDITABLE_LIST_COPY.edit(
            LISTS_COPY.editListItem("plain"),
            "Read more poetry",
          ),
        ),
      ),
    ).toBeVisible();
    await open(page, pages.portuguese);
    // Every list of the quest, pinned or not, is in its All lists table.
    const allLists = page.getByRole(...named("region", ALL_LISTS));
    const listNames = allLists.getByRole("rowheader").getByRole("link");
    await expect(listNames).toHaveText([
      STARTING_TASKS_NAME,
      "Ideas",
      "Poetry",
    ]);
    await expect(listRow(allLists, STARTING_TASKS_NAME)).toContainText(
      "3 open",
    );
    await expect(listRow(allLists, "Ideas")).toContainText("0 imprints");
    await expect(listRow(allLists, "Poetry")).toContainText("1 imprint");
    await open(page, pages.life);
    await expect(listNames.filter({ hasText: "Ideas" })).toHaveCount(0);
  });
});

test.describe("use_case_quest_panel", () => {
  test("the quest panel has no header", async ({ account, page, pages }) => {
    await logIn(page, account, pages.life);
    await whenHydrated(page);
    const panel = page.getByRole(
      ...named("dialog", QUEST_OVERVIEW_COPY.panel.label),
    );
    await expect(panel).toBeVisible();
    await expect(panel.getByRole(...named("heading", "Life"))).toHaveCount(0);
    await expect(
      panel.getByRole(
        ...named("link", "Members Just you. Invite others by email."),
      ),
    ).toBeVisible();
  });
});
