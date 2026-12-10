// The scenarios in issue #1364, through the built site.
import { expect, type Locator, type Page } from "@playwright/test";
import type { Route } from "next";
import { saveUserName, type User } from "@/accounts/users-store.ts";
import { readExperience } from "@/experience/experience-store.ts";
import type { QuestId } from "@/ids.ts";
import type { ListItemId } from "@/lists/list-item.ts";
import { changeListItemNote } from "@/lists/list-item-note-store.ts";
import { listPath } from "@/lists/list-path.ts";
import { readLists, saveList } from "@/lists/list-store.ts";
import { NOTE_MAX } from "@/notes/plain-note.ts";
import { LIST_ITEM_NOTES_COPY as NOTES } from "@/ui/copy/list-item-notes.ts";
import { LIST_ITEM_PAGE_COPY as ITEM } from "@/ui/copy/list-item-page.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { PROBLEMS_COPY } from "@/ui/copy/problems.ts";
import { test as base } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
import { named } from "../support/stable/named.ts";
import {
  click,
  fill,
  open,
  press,
  revisit,
  select,
} from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";

const TASK = "Draft chapter 2";
const EDITED = "Draft chapter two";
const OUTLINE = "Use the outline";
const MEETING = "Use the outline from the meeting";
const FIGURES = "Ask about figures";
const AUTHOR = "Autumn";
const TASK_LINK = /^Draft chapter 2\b.*Opens in a new tab/u;
const CHECKED_LABEL = "Uncheck";

interface Thesis {
  readonly questId: QuestId;
  readonly itemId: ListItemId;
  readonly tasks: Route;
  readonly item: Route;
}

const test = base.extend<{ readonly thesis: Thesis }>({
  thesis: async (
    {
      account,
      testData,
    }: { readonly account: User; readonly testData: TestData },
    use: (thesis: Thesis) => Promise<void>,
  ): Promise<void> => {
    const quest = await testData.quest("Thesis");
    const [tasks] = await readLists(account.id, quest.id);
    requireTestCondition(tasks !== undefined, "Thesis has Tasks");
    const item = await testData.task(quest, TASK);
    const address = { questId: quest.id, listId: tasks.id };
    await use({
      questId: quest.id,
      itemId: item.id,
      tasks: listPath(address),
      item: listPath({ ...address, itemId: item.id }),
    });
  },
});

function notesForTask(page: Page): Locator {
  return page.getByRole(...named("region", NOTES.heading("task")));
}

function taskHeading(page: Page): Locator {
  return page.getByRole(...named("heading", TASK, { level: 2 }));
}

async function itemMenu(item: Page | Locator): Promise<Locator> {
  await click(item.getByRole(...named("button", LISTS_COPY.actions("task"))));
  return item.getByRole("menu");
}

async function writeNote(page: Page, text: string): Promise<Locator> {
  const notes = notesForTask(page);
  await click(notes.getByRole(...named("button", NOTES.add)));
  const field = notes.getByRole(...named("textbox", NOTES.field));
  await fill(field, text);
  return field;
}

async function addNote(page: Page, text: string): Promise<void> {
  await writeNote(page, text);
  await click(notesForTask(page).getByRole(...named("button", NOTES.save)));
  await expect(
    notesForTask(page).getByRole("paragraph").filter({ hasText: text }),
  ).toBeVisible();
}

test.describe("use_case_list_item_page", () => {
  test("clicking a list item opens its page", async ({
    account,
    page,
    thesis,
  }) => {
    await logIn(page, account, thesis.tasks);
    const [item] = await Promise.all([
      page.waitForEvent("popup"),
      click(page.getByRole(...named("link", TASK_LINK))),
    ]);
    await expect(item).toHaveURL(thesis.item);
    await expect(taskHeading(item)).toBeVisible();
    await expect(
      item.getByRole(...named("link", ITEM.back("Tasks"))),
    ).toHaveAttribute("href", thesis.tasks);
  });

  test("the page survives a reload", async ({ account, page, thesis }) => {
    await logIn(page, account, thesis.item);
    await revisit(page, "reload");
    await expect(taskHeading(page)).toBeVisible();
    await expect(page).toHaveURL(thesis.item);
  });

  test("checking off a task stays in the list", async ({
    account,
    page,
    thesis,
  }) => {
    await logIn(page, account, thesis.tasks);
    const row = page.getByRole("listitem").filter({ hasText: TASK });
    await click(row.getByRole(...named("checkbox", LISTS_COPY.checkOff)));
    await expect(
      row.getByRole(...named("checkbox", CHECKED_LABEL)),
    ).toBeChecked();
    await expect(page).toHaveURL(thesis.tasks);
  });

  test("editing an item's text from the list", async ({
    account,
    page,
    thesis,
  }) => {
    await logIn(page, account, thesis.tasks);
    const row = page.getByRole("listitem").filter({ hasText: TASK });
    const menu = await itemMenu(row);
    await click(
      menu.getByRole(...named("menuitem", LISTS_COPY.editListItem("task"))),
    );
    const field = page.getByRole(
      ...named("textbox", LISTS_COPY.editListItem("task")),
    );
    await fill(field, EDITED);
    await press(field, "Enter");
    await expect(
      page.getByRole(...named("link", ITEM.link(EDITED, 0).label)),
    ).toHaveAttribute("href", thesis.item);
  });

  test("a user outside the quest can't open the page", async ({
    otherAccount,
    page,
    thesis,
  }) => {
    await logIn(page, otherAccount, thesis.item);
    await expect(
      page.getByRole(...named("heading", PROBLEMS_COPY.notFoundHeading)),
    ).toBeVisible();
    await expect(taskHeading(page)).toHaveCount(0);
  });
});

test.describe("use_case_note_list_item", () => {
  test("adding a note", async ({ account, page, thesis }) => {
    await saveUserName(account.id, AUTHOR);
    const experience = await readExperience(account.id);
    await logIn(page, account, thesis.item);
    await addNote(page, MEETING);
    await expect(
      notesForTask(page).getByText(AUTHOR, { exact: true }),
    ).toBeVisible();
    await click(page.getByRole(...named("link", ITEM.back("Tasks"))));
    await expect(page.getByRole(...named("link", TASK_LINK))).toContainText(
      "1 note",
    );
    expect(await readExperience(account.id)).toStrictEqual(experience);
  });

  test("cancel adds no note", async ({ account, page, thesis }) => {
    await logIn(page, account, thesis.item);
    const field = await writeNote(page, "Maybe");
    await press(field, "Escape");
    await expect(field).toHaveCount(0);
    await expect(notesForTask(page).getByText(NOTES.empty)).toBeVisible();
    await expect(
      notesForTask(page).getByRole(...named("button", NOTES.add)),
    ).toBeFocused();
  });

  test("a note that is too long is refused", async ({
    account,
    page,
    thesis,
  }) => {
    await logIn(page, account, thesis.item);
    const draft = "x".repeat(NOTE_MAX + 1);
    const field = await writeNote(page, draft);
    await click(notesForTask(page).getByRole(...named("button", NOTES.save)));
    await expect(notesForTask(page).getByText(NOTES.invalidText)).toBeVisible();
    await expect(field).toHaveValue(draft);
  });

  test("notes follow their item through Move, Undo and Redo", async ({
    account,
    page,
    thesis,
  }) => {
    const later = await saveList(account.id, thesis.questId, {
      name: "Later",
      type: "task",
    });
    requireTestCondition(
      typeof later === "object" && "id" in later,
      "Later was created",
    );
    await changeListItemNote(account.id, {
      questId: thesis.questId,
      itemId: thesis.itemId,
      change: { kind: "add", text: OUTLINE },
    });
    await logIn(page, account, thesis.item);
    const menu = await itemMenu(page);
    const move = LISTS_COPY.move("task");
    await click(menu.getByRole(...named("menuitem", move.menu)));
    const dialog = page.getByRole(...named("dialog", move.title));
    await select(
      dialog.getByRole(...named("combobox", LISTS_COPY.fields.list)),
      { label: "Later" },
    );
    await click(dialog.getByRole(...named("button", move.title)));
    const back = page.getByRole(...named("link", ITEM.back("Later")));
    await expect(back).toBeVisible();
    await expect(notesForTask(page).getByText(OUTLINE)).toBeVisible();
    const address = { questId: thesis.questId, listId: later.id };
    await expect(back).toHaveAttribute("href", listPath(address));
    const destination = listPath({ ...address, itemId: thesis.itemId });
    await expect(page).toHaveURL(destination);
    await click(page.getByRole(...named("button", LISTS_COPY.undo)));
    await expect(page).toHaveURL(thesis.item);
    await expect(notesForTask(page).getByText(OUTLINE)).toBeVisible();
    await click(page.getByRole(...named("button", LISTS_COPY.redo)));
    await expect(page).toHaveURL(destination);
    await expect(notesForTask(page).getByText(OUTLINE)).toBeVisible();
    await open(page, thesis.item, { destinationUrl: destination });
    await expect(notesForTask(page).getByText(OUTLINE)).toBeVisible();
  });

  test("removing a note can be undone", async ({ account, page, thesis }) => {
    await changeListItemNote(account.id, {
      questId: thesis.questId,
      itemId: thesis.itemId,
      change: { kind: "add", text: OUTLINE },
    });
    await logIn(page, account, thesis.item);
    const notes = notesForTask(page);
    await click(notes.getByRole(...named("button", NOTES.removeFor(1))));
    await expect(notes.getByText(OUTLINE)).toHaveCount(0);
    await click(notes.getByRole(...named("button", NOTES.undo)));
    await expect(notes.getByText(OUTLINE)).toBeVisible();
  });

  test("a member reads and writes notes", async ({
    account,
    otherAccount,
    page,
    thesis,
    newDevice,
  }) => {
    await addMember(account, thesis.questId, otherAccount);
    await changeListItemNote(account.id, {
      questId: thesis.questId,
      itemId: thesis.itemId,
      change: { kind: "add", text: OUTLINE },
    });
    const member = await (await newDevice()).newPage();
    await logIn(member, otherAccount, thesis.item);
    await expect(notesForTask(member).getByText(OUTLINE)).toBeVisible();
    await addNote(member, FIGURES);
    await logIn(page, account, thesis.item);
    await expect(notesForTask(page).getByText(OUTLINE)).toBeVisible();
    await expect(notesForTask(page).getByText(FIGURES)).toBeVisible();
  });
});
