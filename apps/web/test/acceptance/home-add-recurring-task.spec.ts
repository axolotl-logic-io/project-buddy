// Home's recurring task scenarios through the built site.
import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import type { QuestId } from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";
import {
  readListItemsNow,
  writeListContents,
} from "@/lists/list-item-store.ts";
import { readLists, saveList } from "@/lists/list-store.ts";
import { ensureLife } from "@/quests/store.ts";
import type { Cadence } from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { test as base } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
import { named } from "../support/stable/named.ts";
import {
  click,
  fill,
  open,
  press,
  select,
} from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";
import {
  testData as dataFor,
  type TestData,
} from "../support/test-database/data-test-kit.ts";
import { ownLife } from "./life-test-kit.ts";

const CALL = "Call Mum";
const CLEAN = "Clean the bathroom";
const SHARPEN = "Sharpen the shears";

interface Destination {
  readonly questId: QuestId;
  readonly id: ListId;
}

async function listNamed(
  user: User,
  questId: QuestId,
  name: string,
): Promise<Destination> {
  const list = (await readLists(user.id, questId)).find(
    (row) => row.name === name,
  );
  requireTestCondition(list !== undefined, `No list named ${name}`);
  return { id: list.id, questId };
}

async function makeRecurring(
  user: User,
  list: Destination,
  text: string,
  cadence: Cadence,
): Promise<void> {
  await writeListContents(user.id, list.questId, list.id, {
    kind: "add",
    text,
  });
  const added = (await readListItemsNow(user.id, list.questId, list.id)).at(-1);
  requireTestCondition(added?.text === text, `No task named ${text}`);
  await writeListContents(user.id, list.questId, list.id, {
    kind: "recurring",
    id: added.id,
    cadence,
  });
}

interface Background {
  readonly tasksLabel: string;
  readonly choresLabel: string;
  readonly tasks: Destination;
  readonly chores: Destination;
}

const test = base.extend<{ background: Background }>({
  background: async (
    {
      account,
      testData,
    }: { readonly account: User; readonly testData: TestData },
    use: (background: Background) => Promise<void>,
  ): Promise<void> => {
    await ensureLife(account.id);
    const life = await ownLife(account.id);
    const tasks = await listNamed(account, life.id, "Tasks");
    await makeRecurring(account, tasks, CALL, "weekly");

    const garden = await testData.quest("Garden");
    const starting = await listNamed(account, garden.id, "Tasks");
    const ideas = await listNamed(account, garden.id, "Ideas");
    const chores = await saveList(
      account.id,
      garden.id,
      { name: "Chores", type: "task" },
      { listId: starting.id },
    );
    requireTestCondition(
      typeof chores === "object" && "id" in chores,
      "Garden has no Chores list",
    );
    await saveList(account.id, garden.id, { name: "Planting", type: "task" });
    await saveList(
      account.id,
      garden.id,
      { name: "Seeds", type: "plain" },
      { listId: ideas.id },
    );
    await use({
      tasksLabel: HOME_COPY.listName(life.name, "Tasks"),
      choresLabel: HOME_COPY.listName(garden.name, chores.name),
      tasks,
      chores: { id: chores.id, questId: garden.id },
    });
  },
});

function card(page: Page, cadence: Cadence): Locator {
  return page.getByRole(
    ...named("region", CADENCE_COPY.words(cadence).heading),
  );
}

async function addDialog(page: Page, cadence: Cadence): Promise<Locator> {
  const selected = card(page, cadence);
  await click(
    selected.getByRole(...named("button", HOME_COPY.addTask(cadence))),
  );
  return page.getByRole(...named("dialog", HOME_COPY.addTask(cadence)));
}

function field(row: Locator): Locator {
  return row.getByRole(...named("textbox", HOME_COPY.taskField));
}

function menu(row: Locator): Locator {
  return row.getByRole(...named("combobox", HOME_COPY.listField));
}

function listPage(list: Destination): string {
  return `/quests/${list.questId}?section=${list.id}`;
}

test.describe("use_case_home_add_recurring_task", () => {
  test("every cadence has a card", { tag: "@discoverability" }, async ({
    account,
    background,
    page,
  }) => {
    await logIn(page, account);

    await expect(card(page, "daily")).toBeVisible();
    await expect(
      card(page, "weekly").getByRole(...named("link", "Life")),
    ).toHaveAttribute("href", `/quests/${background.tasks.questId}`);
    await expect(
      card(page, "monthly").getByText(HOME_COPY.noTasks("monthly")),
    ).toBeVisible();
  });

  test("the list menu offers task lists only", {
    tag: "@discoverability",
  }, async ({ account, background, page }) => {
    await logIn(page, account);
    const row = await addDialog(page, "weekly");

    await expect(menu(row)).toHaveValue(background.tasksLabel);
    await click(menu(row));
    await expect(page.getByRole("option")).toHaveText([
      "Life › Tasks",
      "Garden › Chores",
      "Garden › Planting",
    ]);
  });

  test("adds a weekly task to the default list", {
    tag: "@keyboard-focus",
  }, async ({ account, background, page }) => {
    await logIn(page, account);
    const row = await addDialog(page, "weekly");
    await expect(field(row)).toBeFocused();
    await fill(field(row), CLEAN);
    await click(row.getByRole(...named("button", HOME_COPY.add)));

    const life = card(page, "weekly")
      .getByRole("rowgroup")
      .filter({ has: page.getByRole(...named("link", "Life")) });
    await expect(life.getByRole(...named("rowheader", CLEAN))).toBeVisible();
    await expect(card(page, "weekly").getByRole("status")).toHaveText(
      HOME_COPY.taskAdded(CLEAN, "Life", "Tasks"),
    );
    await expect(row).toBeHidden();
    await expect(
      card(page, "weekly").getByRole(
        ...named("button", HOME_COPY.addTask("weekly")),
      ),
    ).toBeFocused();

    await open(page, listPage(background.tasks));
    const task = page.getByRole("listitem").filter({ hasText: CLEAN });
    await expect(
      task.getByRole(...named("img", CADENCE_COPY.repeats("weekly"))),
    ).toBeVisible();
  });

  test("starts on the list of the newest task of that cadence", {
    tag: "@discoverability",
  }, async ({ account, background, page }) => {
    await makeRecurring(account, background.tasks, "Read a novel", "monthly");
    await makeRecurring(account, background.chores, "Pay rent", "monthly");
    await logIn(page, account);
    const row = await addDialog(page, "monthly");

    await expect(menu(row)).toHaveValue(background.choresLabel);
  });

  test("changing cadence adds to that section and Undo takes the task back", {
    tag: "@feedback-recovery",
  }, async ({ account, background, page }) => {
    await logIn(page, account);
    const row = await addDialog(page, "weekly");
    await select(menu(row), { label: "Garden › Chores" });
    await click(
      row.getByRole(
        ...named("button", CADENCE_COPY.menu(CADENCE_COPY.choice("weekly"))),
      ),
    );
    await click(
      page.getByRole(...named("menuitemradio", CADENCE_COPY.repeat("monthly"))),
    );
    await fill(field(row), SHARPEN);
    await press(field(row), "Enter");
    const garden = card(page, "monthly")
      .getByRole("rowgroup")
      .filter({ has: page.getByRole(...named("link", "Garden")) });
    await expect(
      garden.getByRole(...named("rowheader", SHARPEN)),
    ).toBeVisible();
    await expect(row).toBeHidden();

    await click(
      card(page, "weekly").getByRole(...named("button", LISTS_COPY.undo)),
    );
    await expect(garden).not.toBeAttached();
    await expect(card(page, "weekly").getByRole("status")).toHaveText(
      LISTS_COPY.undoneChange,
    );
    await open(page, listPage(background.chores));
    await expect(
      page.getByRole(...named("heading", "Chores", { level: 1 })),
    ).toBeVisible();
    await expect(page.getByText(SHARPEN, { exact: true })).not.toBeAttached();
  });

  test("pressing Esc closes the dialog", { tag: "@keyboard-focus" }, async ({
    account,
    background,
    page,
  }) => {
    await logIn(page, account);
    const row = await addDialog(page, "daily");
    await expect(menu(row)).toHaveValue(background.tasksLabel);

    await press(field(row), "Escape");

    await expect(
      card(page, "daily").getByRole(
        ...named("button", HOME_COPY.addTask("daily")),
      ),
    ).toBeFocused();
  });

  test("a shared quest's task lists are offered", {
    tag: "@discoverability",
  }, async ({ account, background, otherAccount, page }) => {
    const band = await dataFor(otherAccount).quest("Band");
    await saveList(otherAccount.id, band.id, {
      name: "Practice",
      type: "task",
    });
    await addMember(otherAccount, band.id, account);
    await logIn(page, account);
    const row = await addDialog(page, "daily");

    await expect(menu(row)).toHaveValue(background.tasksLabel);
    await click(menu(row));
    await expect(
      page.getByRole(...named("option", "Band › Practice")),
    ).toBeAttached();
  });
});
