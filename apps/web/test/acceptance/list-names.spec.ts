// Issue #1531's create and rename scenarios through the built site.
import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import type { QuestId } from "@/ids.ts";
import { readLists, saveList } from "@/lists/list-store.ts";
import { readLife } from "@/quests/quest-index-store.ts";
import { ensureLife } from "@/quests/store.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import { click, fill } from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";

const NAME_TAKEN = "Life already has a list named Tasks.";
const NEW_LIST: typeof QUEST_OVERVIEW_COPY.newList =
  QUEST_OVERVIEW_COPY.newList;

async function lifeOf(account: User): Promise<QuestId> {
  await ensureLife(account.id);
  const life = await readLife(account.id);
  requireTestCondition(life !== undefined, "The account has no Life");
  return life.quest.id;
}

function nameField(form: Locator): Locator {
  return form.getByRole(...named("textbox", LISTS_COPY.fields.name));
}

async function createList(page: Page, name: string): Promise<Locator> {
  await click(
    page
      .getByRole(...named("form", QUEST_OVERVIEW_COPY.addBox.label))
      .getByRole(...named("button", QUEST_OVERVIEW_COPY.addBox.newList)),
  );
  const kind = page.getByRole(...named("dialog", NEW_LIST.title));
  await click(kind.getByRole(...named("button", NEW_LIST.next)));
  const details = page.getByRole(...named("dialog", NEW_LIST.titleOf("task")));
  await fill(nameField(details), name);
  await click(details.getByRole(...named("button", NEW_LIST.create)));
  return details;
}

test.describe("use_case_set_up_list", () => {
  test("a new list can't reuse a name", async ({ account, page }) => {
    const life = await lifeOf(account);
    const draft = "  tasks  ";
    await logIn(page, account, `/quests/${life}`);

    const dialog = await createList(page, draft);

    await expect(dialog.getByText(NAME_TAKEN)).toBeVisible();
    await expect(nameField(dialog)).toHaveValue(draft);
    expect(
      (await readLists(account.id, life)).map(({ name }) => name),
    ).toStrictEqual(["Tasks", "Ideas", "Dates"]);
  });

  test("a rename can't reuse a name", async ({ account, page }) => {
    const life = await lifeOf(account);
    const ideas = (await readLists(account.id, life)).find(
      ({ name }) => name === "Ideas",
    );
    requireTestCondition(ideas !== undefined, "Life has no Ideas list");
    await logIn(page, account, `/quests/${life}?section=${ideas.id}`);
    await click(page.getByRole(...named("button", LISTS_COPY.settings)));
    const settings = page.getByRole(...named("form", LISTS_COPY.settings));
    await fill(nameField(settings), "Tasks");
    await click(settings.getByRole(...named("button", LISTS_COPY.save)));

    await expect(settings.getByText(NAME_TAKEN)).toBeVisible();
    await expect(nameField(settings)).toHaveValue("Tasks");
    expect(
      (await readLists(account.id, life)).map(({ name }) => name),
    ).toStrictEqual(["Tasks", "Ideas", "Dates"]);
  });

  test("another quest can use the name", async ({
    account,
    page,
    testData,
  }) => {
    await lifeOf(account);
    const quest = await testData.quest("Learn Portuguese");
    const [tasks] = await readLists(account.id, quest.id);
    requireTestCondition(
      tasks?.name === "Tasks",
      "The quest has no starting Tasks list",
    );
    await saveList(
      account.id,
      quest.id,
      { name: "Practice", type: "task" },
      { listId: tasks.id },
    );
    await logIn(page, account, `/quests/${quest.id}`);

    const dialog = await createList(page, "Tasks");

    await expect(dialog).toBeHidden();
    expect(
      (await readLists(account.id, quest.id)).map(({ name }) => name),
    ).toStrictEqual(["Practice", "Ideas", "Tasks"]);
  });
});
