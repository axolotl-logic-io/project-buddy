import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import type { QuestId } from "@/ids.ts";
import { pinList } from "@/lists/list-pin-store.ts";
import { saveList } from "@/lists/list-store.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { LINK_PAGE_COPY } from "@/ui/copy/login.ts";
import { PERFORMANCE_COPY } from "@/ui/copy/performances.ts";
import { QUEST_MEMBERS_COPY } from "@/ui/copy/quest-members.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { QUEST_STATUS_COPY } from "@/ui/copy/quest-status.ts";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { quickAdd } from "../support/parts/quick-add/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import {
  check,
  click,
  fill,
  open,
  revisit,
  select,
} from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";
import { signInLinkIn, waitForEmailsTo } from "./outbox.ts";

const RITE_CHOICE = /^Garden rite/u;
const MEMBERS_LINK = /^Members /u;

// The name link of the quest Overview's pinned Tasks list.
function tasksLink(page: Page): Locator {
  return page
    .getByRole(...named("region", LISTS_COPY.types.task))
    .getByRole(...named("link", LISTS_COPY.types.task));
}

// A new list in the quest, pinned on its Overview after its Tasks list.
async function pinnedList(
  owner: User,
  questId: QuestId,
  input: Parameters<typeof saveList>[2],
): Promise<void> {
  const list = await saveList(owner.id, questId, input);
  requireTestCondition(
    typeof list === "object" && "id" in list,
    `${input.name} was made`,
  );
  expect(await pinList(owner.id, questId, list.id, true)).toBe("saved");
}

test.describe("quest workflows", () => {
  test("use_case_join_quest_by_link", async ({
    account,
    newDevice,
    otherAccount,
    page,
    testData,
  }) => {
    const quest = await testData.quest("Shared garden");
    await logIn(page, account, `/quests/${quest.id}?section=members`);
    await fill(
      page.getByRole(...named("textbox", QUEST_MEMBERS_COPY.emailLabel)),
      otherAccount.email,
    );
    await click(page.getByRole(...named("button", QUEST_MEMBERS_COPY.invite)));
    const [email] = await waitForEmailsTo(otherAccount.email, 1);
    const invitee = await newDevice();
    const joinedPage = await invitee.newPage();
    await open(joinedPage, signInLinkIn(email));
    const accept = joinedPage.getByRole(
      ...named("button", LINK_PAGE_COPY.continue),
    );
    await click(accept);
    await expect(joinedPage).toHaveURL(`/quests/${quest.id}`);
    const heading = joinedPage.getByRole(
      ...named("heading", quest.name, { level: 1 }),
    );
    await expect(heading).toBeVisible();
    await revisit(joinedPage, "reload");
    await expect(heading).toBeVisible();
  });

  test("use_case_send_message", async ({ account, page, testData }) => {
    const quest = await testData.quest("Garden");
    const rite = await testData.rite("Garden rite");
    const message = "Order sunflower seeds";
    await logIn(page, account, `/quests/${quest.id}`);
    const perform = page.getByRole(
      ...named("button", QUEST_OVERVIEW_COPY.performRiteOn("Tasks")),
    );
    await click(perform);
    const dialog = page.getByRole(
      ...named("dialog", QUEST_OVERVIEW_COPY.performRite),
    );
    await check(dialog.getByRole(...named("radio", RITE_CHOICE)));
    await click(dialog.getByRole(...named("button", PERFORMANCE_COPY.start)));
    const performance = page.getByRole(...named("region", rite.name));
    await fill(
      performance.getByRole(...named("textbox", PERFORMANCE_COPY.message)),
      message,
    );
    const send = performance.getByRole(
      ...named("button", PERFORMANCE_COPY.send),
    );
    await click(send);
    await expect(
      performance.getByText("Noted.", { exact: true }),
    ).toBeVisible();
    await expect(
      performance.getByRole(...named("button", PERFORMANCE_COPY.stop)),
    ).toBeEnabled();
    await revisit(page, "reload");

    await expect(performance.getByText(message, { exact: true })).toHaveCount(
      1,
    );
    await expect(performance.getByText("Noted.", { exact: true })).toHaveCount(
      1,
    );
    const tasks = page.getByRole(...named("list", LISTS_COPY.types.task));
    await expect(tasks.getByText(message, { exact: true })).toHaveCount(1);
  });

  test("use_case_quick_add", async ({ account, page, testData }) => {
    const quest = await testData.quest("Pottery");
    await pinnedList(account, quest.id, {
      name: "Sketches",
      type: "quick-note",
    });
    const note = "Sketch the blue bowl";
    await logIn(page, account, `/quests/${quest.id}`);
    const dialog = await quickAdd.open(page);
    await quickAdd.add(dialog, note, "Sketches");
    const add = quickAdd.submitButton(dialog);
    await expect(dialog.getByRole("status")).toHaveText(
      QUICK_ADD_COPY.savedToList(quest.name, "Sketches"),
    );
    await expect(add).toBeEnabled();
    await revisit(page, "reload");
    const sketches = page.getByRole(...named("list", "Sketches"));
    await expect(sketches.getByText(note, { exact: true })).toHaveCount(1);
    const tasks = page.getByRole(...named("list", LISTS_COPY.types.task));
    await expect(tasks.getByText(note, { exact: true })).toHaveCount(0);
  });

  test("use_case_quest_lists", async ({ account, page, testData }) => {
    const quest = await testData.quest("Travel");
    const task = await testData.task(quest, "Renew the passport");
    await pinnedList(account, quest.id, { name: "Errands", type: "task" });
    await logIn(page, account, `/quests/${quest.id}`);
    await click(tasksLink(page));
    // The overview shows the same Tasks list and row, so the list page must
    // have replaced it before the row's menu opens, or the menu goes with it.
    const back = page
      .getByRole(...named("navigation", SITE_COPY.breadcrumbs))
      .getByRole(...named("link", quest.name));
    await expect(back).toBeVisible();
    const tasks = page.getByRole(...named("list", LISTS_COPY.types.task));
    const taskRow = tasks.getByRole("listitem").filter({ hasText: task.text });
    const actions = taskRow.getByRole(
      ...named("button", LISTS_COPY.actions("task")),
    );
    await click(actions);
    await click(
      page.getByRole(...named("menuitem", LISTS_COPY.move("task").menu)),
    );

    const move = page.getByRole(
      ...named("dialog", LISTS_COPY.move("task").title),
    );
    await select(move.getByRole(...named("combobox", LISTS_COPY.fields.list)), {
      label: "Errands",
    });
    await click(
      move.getByRole(...named("button", LISTS_COPY.move("task").title)),
    );
    await expect(taskRow).toHaveCount(0);
    await click(back);
    const errands = page.getByRole(...named("list", "Errands"));
    const moved = errands.getByText(task.text, { exact: true });
    await expect(moved).toBeVisible();
    await revisit(page, "reload");
    await expect(moved).toHaveCount(1);
    await expect(taskRow).toHaveCount(0);
  });

  test("use_case_quest_panel", async ({ account, page, testData }) => {
    const quest = await testData.quest("Garden");
    await testData.task(quest, "Water the beans");
    await logIn(page, account, `/quests/${quest.id}`);
    // Desktop browsers dock the quest panel beside the page.
    const panel = page.getByRole(
      ...named("dialog", QUEST_OVERVIEW_COPY.panel.label),
    );
    const status = panel.getByRole(
      ...named("region", QUEST_OVERVIEW_COPY.status),
    );
    await expect(
      status.getByRole(...named("button", QUEST_STATUS_COPY.complete)),
    ).toBeVisible();
    await expect(
      status.getByRole(...named("button", QUEST_STATUS_COPY.abandon)),
    ).toBeVisible();

    await click(tasksLink(page));
    await expect(
      page
        .getByRole(...named("navigation", SITE_COPY.breadcrumbs))
        .getByRole(...named("link", quest.name)),
    ).toBeVisible();
    await expect(panel.getByRole(...named("link", MEMBERS_LINK))).toBeVisible();
    await expect(status).toHaveCount(0);
  });
});
