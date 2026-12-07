// Issue #1523's scenarios through the built site.
import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import { readLists } from "@/lists/list-store.ts";
import { readLife } from "@/quests/quest-index-store.ts";
import { ensureLife } from "@/quests/store.ts";
import type { Cadence } from "@/streaks/streaks.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { test as base } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { containing, named } from "../support/stable/named.ts";
import { click, fill, open, press } from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";

const FLOSS = "Floss";
const FERNS = "Water the ferns";

interface LifePages {
  readonly overview: string;
  readonly tasks: string;
}

const test = base.extend<{ life: LifePages }>({
  life: async (
    { account }: { readonly account: User },
    use: (life: LifePages) => Promise<void>,
  ): Promise<void> => {
    await ensureLife(account.id);
    const life = (await readLife(account.id))?.quest;
    requireTestCondition(life !== undefined, "The account has no Life");
    const tasks = (await readLists(account.id, life.id)).find(
      ({ name }) => name === "Tasks",
    );
    requireTestCondition(tasks !== undefined, "Life has no Tasks list");
    const overview = `/quests/${life.id}`;
    await use({ overview, tasks: `${overview}?section=${tasks.id}` });
  },
});

function taskField(page: Page): Locator {
  return page.getByRole(
    ...named("searchbox", LIST_PAGE_COPY.searchIn("task", "Tasks")),
  );
}

function taskRow(page: Page, text: string): Locator {
  return page.getByRole("listitem").filter({ hasText: text });
}

async function chooseRepeat(page: Page, cadence: Cadence): Promise<void> {
  await click(page.getByRole(...named("button", "Repeat: One-off")));
  await click(page.getByRole(...named("menuitemradio", `Repeat ${cadence}`)));
}

async function enterTask(page: Page, text: string): Promise<void> {
  const field = taskField(page);
  await fill(field, text);
  await press(field, "Enter");
}

test.describe("use_case_recurring_tasks", () => {
  test("adds a daily task from the List page", {
    tag: "@keyboard-focus",
  }, async ({ account, life, page }) => {
    await logIn(page, account);
    await open(page, life.tasks);
    await chooseRepeat(page, "daily");
    await enterTask(page, FLOSS);

    await expect(
      taskRow(page, FLOSS).getByRole(...named("img", "Repeats daily")),
    ).toBeVisible();
    await expect(taskField(page)).toHaveValue("");
    await expect(taskField(page)).toBeFocused();
    await expect(
      page.getByRole(...named("button", "Repeat: Daily")),
    ).toBeVisible();
  });

  test("adds a one-off task by default", async ({ account, life, page }) => {
    await logIn(page, account);
    await open(page, life.tasks);
    await expect(
      page.getByRole(...named("button", "Repeat: One-off")),
    ).toBeVisible();
    await enterTask(page, "Buy stamps");

    const task = taskRow(page, "Buy stamps");
    await expect(task).toBeVisible();
    await expect(
      task.getByRole(...named("img", containing("Repeats "))),
    ).toHaveCount(0);
  });

  test("hides the cadence menu when Ideas is chosen", {
    tag: "@discoverability",
  }, async ({ account, life, page }) => {
    await logIn(page, account);
    await open(page, life.overview);

    const box = page.getByRole(
      ...named("form", QUEST_OVERVIEW_COPY.addBox.label),
    );
    await expect(
      box.getByRole(...named("button", "Repeat: One-off")),
    ).toBeVisible();
    await click(box.getByRole(...named("radio", "Ideas")));

    await expect(
      box.getByRole(...named("button", containing("Repeat:"))),
    ).toHaveCount(0);
  });

  test("adds a weekly task from Overview", async ({ account, life, page }) => {
    await logIn(page, account);
    await open(page, life.overview);
    await chooseRepeat(page, "weekly");
    await fill(taskField(page), FERNS);
    const box = page.getByRole(
      ...named("form", QUEST_OVERVIEW_COPY.addBox.label),
    );
    await click(box.getByRole(...named("button", LIST_PAGE_COPY.add)));
    await expect(taskField(page)).toHaveValue("");

    await open(page, life.tasks);
    await expect(
      taskRow(page, FERNS).getByRole(...named("img", "Repeats weekly")),
    ).toBeVisible();
  });

  test("undo removes the new recurring task", {
    tag: "@feedback-recovery",
  }, async ({ account, life, page }) => {
    await logIn(page, account);
    await open(page, life.tasks);
    await chooseRepeat(page, "daily");
    await enterTask(page, FLOSS);
    await expect(taskRow(page, FLOSS)).toBeVisible();

    await click(page.getByRole(...named("button", LISTS_COPY.undo)));

    await expect(taskRow(page, FLOSS)).toHaveCount(0);
  });
});
