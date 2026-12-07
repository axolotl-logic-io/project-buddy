import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import { readListItemsNow } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import { readLife } from "@/quests/quest-index-store.ts";
import { ensureLife } from "@/quests/store.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { TEST_RELEASE_HEADER } from "../../scripts/test-env/release-state.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import { fill, press } from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";

const UPDATING = "App is updating, try again in a few minutes.";
const TASK = "Floss";

async function lifeTasks(account: User): Promise<{
  readonly path: string;
  readonly texts: () => Promise<readonly string[]>;
}> {
  await ensureLife(account.id);
  const life = (await readLife(account.id))?.quest;
  requireTestCondition(life !== undefined, "The account has no Life");
  const list = (await readLists(account.id, life.id)).find(
    ({ name }) => name === "Tasks",
  );
  requireTestCondition(list !== undefined, "Life has no Tasks list");
  return {
    path: `/quests/${life.id}?section=${list.id}`,
    texts: async (): Promise<readonly string[]> =>
      (await readListItemsNow(account.id, life.id, list.id)).map(
        ({ text }) => text,
      ),
  };
}

function taskField(page: Page): Locator {
  return page.getByRole(
    ...named("searchbox", LIST_PAGE_COPY.searchIn("task", "Tasks")),
  );
}

function setRelease(page: Page, phase: "closed" | "open"): Promise<void> {
  return page.setExtraHTTPHeaders({ [TEST_RELEASE_HEADER]: phase });
}

async function refuseFloss(page: Page): Promise<void> {
  const field = taskField(page);
  await fill(field, TASK);
  await press(field, "Enter");
  await expect(
    page.getByRole("alert").filter({ hasText: UPDATING }),
  ).toBeVisible();
}

test.describe("use_case_act_during_update", () => {
  test("a page opens during a release", async ({ account, page }) => {
    const { path } = await lifeTasks(account);
    await setRelease(page, "closed");

    await logIn(page, account, path);

    await expect(
      page.getByRole(...named("heading", LISTS_COPY.types.task, { level: 1 })),
    ).toBeVisible();
    await expect(taskField(page)).toBeVisible();
    await expect(page.getByText("Project Buddy is upgrading")).toHaveCount(0);
  });

  test("a save during a release says the app is updating", async ({
    account,
    page,
  }) => {
    const { path, texts } = await lifeTasks(account);
    await logIn(page, account, path);
    await setRelease(page, "closed");

    await refuseFloss(page);

    await expect(page).toHaveURL(path);
    await expect(taskField(page)).toHaveValue(TASK);
    expect(await texts()).not.toContain(TASK);
  });

  test("trying again after the release succeeds", async ({ account, page }) => {
    const { path, texts } = await lifeTasks(account);
    await logIn(page, account, path);
    await setRelease(page, "closed");
    await refuseFloss(page);

    await setRelease(page, "open");
    await press(taskField(page), "Enter");

    await expect(taskField(page)).toHaveValue("");
    const tasks = page.getByRole(...named("list", LISTS_COPY.types.task));
    await expect(tasks.getByText(TASK, { exact: true })).toHaveCount(1);
    expect((await texts()).filter((text) => text === TASK)).toStrictEqual([
      TASK,
    ]);
  });
});
