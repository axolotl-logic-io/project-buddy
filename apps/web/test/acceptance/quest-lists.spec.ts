// The scenarios in issue #1364, through the built site.
import { expect } from "@playwright/test";
import type { Route } from "next";
import type { User } from "@/accounts/users-store.ts";
import type { QuestId } from "@/ids.ts";
import { listPath } from "@/lists/list-path.ts";
import { readLists } from "@/lists/list-store.ts";
import { EDITABLE_LIST_COPY } from "@/ui/copy/editable-list.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { PROBLEMS_COPY } from "@/ui/copy/problems.ts";
import { test as base } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import { click, fill, open } from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";

const TASK = "Draft chapter 2";
const EDITED = "Draft chapter two";
interface Thesis {
  readonly questId: QuestId;
  readonly tasks: Route;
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
    await testData.task(quest, TASK);
    const address = { questId: quest.id, listId: tasks.id };
    await use({
      questId: quest.id,
      tasks: listPath(address),
    });
  },
});

test.describe("use_case_quest_lists", () => {
  test("editing an item's text from the list", async ({
    account,
    page,
    thesis,
  }) => {
    await logIn(page, account, thesis.tasks);
    const edit = LISTS_COPY.editListItem("task");
    await click(
      page.getByRole(...named("button", EDITABLE_LIST_COPY.edit(edit, TASK))),
    );
    const dialog = page.getByRole(...named("dialog", edit));
    await fill(dialog.getByRole("textbox"), EDITED);
    await click(dialog.getByRole(...named("button", LISTS_COPY.saveEdit)));
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(thesis.tasks);
    await open(page, `/quests/${thesis.questId}`);
    await expect(
      page.getByRole(...named("button", EDITABLE_LIST_COPY.edit(edit, EDITED))),
    ).toBeVisible();
  });

  test("the action menu opens the same edit dialog", async ({
    account,
    page,
    thesis,
  }) => {
    await logIn(page, account, thesis.tasks);
    const row = page.getByRole("listitem").filter({ hasText: TASK });
    await click(row.getByRole(...named("button", LISTS_COPY.actions("task"))));
    const menu = row.getByRole("menu");
    const edit = LISTS_COPY.editListItem("task");
    await click(menu.getByRole(...named("menuitem", edit)));
    const dialog = page.getByRole(...named("dialog", edit));
    const field = dialog.getByRole("textbox");
    await expect(field).toHaveValue(TASK);
    await fill(field, EDITED);
    await click(dialog.getByRole(...named("button", LISTS_COPY.cancel)));
    await expect(dialog).toBeHidden();
    await expect(row).toContainText(TASK);
    await expect(row).not.toContainText(EDITED);
  });

  test("a user outside the quest can't see its scroll", async ({
    otherAccount,
    page,
    thesis,
  }) => {
    await logIn(page, otherAccount, thesis.tasks);
    await expect(
      page.getByRole(...named("heading", PROBLEMS_COPY.notFoundHeading)),
    ).toBeVisible();
  });
});
