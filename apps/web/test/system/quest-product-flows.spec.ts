import { expect } from "@playwright/test";
import { saveList } from "@/lists/list-store.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { LINK_PAGE_COPY } from "@/ui/copy/login.ts";
import { PERFORMANCE_COPY } from "@/ui/copy/performances.ts";
import { QUEST_MEMBERS_COPY } from "@/ui/copy/quest-members.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";
import { SITE_PANEL_COPY } from "@/ui/copy/site.ts";
import { test } from "./fixtures.ts";
import { logIn } from "./log-in.ts";
import { signInLinkIn, waitForEmailsTo } from "./outbox.ts";
import { fillWhenReady, waitForHydrated } from "./page-helpers.ts";

const RITE_CHOICE = /^Garden rite/u;
const TASKS_SECTION_LINK = /^Tasks /u;

test("use_case_join_quest_by_link", { tag: "@product-outcome" }, async ({
  account,
  browser,
  otherAccount,
  otherClientAddress,
  page,
  testData,
}) => {
  const quest = await testData.quest("Shared garden");
  await logIn(page, account);
  await page.goto(`/quests/${quest.id}?section=members`);
  await fillWhenReady(
    page.getByRole("textbox", { name: QUEST_MEMBERS_COPY.emailLabel }),
    otherAccount.email,
  );
  await page
    .getByRole("button", { name: QUEST_MEMBERS_COPY.invite, exact: true })
    .click();
  const [email] = await waitForEmailsTo(otherAccount.email, 1);
  const invitee = await browser.newContext();
  await invitee.setExtraHTTPHeaders({ "x-forwarded-for": otherClientAddress });
  try {
    const joinedPage = await invitee.newPage();
    await joinedPage.goto(signInLinkIn(email));
    const accept = joinedPage.getByRole("button", {
      name: LINK_PAGE_COPY.continue,
    });
    await waitForHydrated(accept);
    await accept.click();
    await expect(joinedPage).toHaveURL(`/quests/${quest.id}`);
    const heading = joinedPage.getByRole("heading", {
      name: quest.name,
      level: 1,
      exact: true,
    });
    await expect(heading).toBeVisible();
    await joinedPage.reload();
    await expect(heading).toBeVisible();
  } finally {
    await invitee.close();
  }
});

test("use_case_send_message", { tag: "@product-outcome" }, async ({
  account,
  page,
  testData,
}) => {
  const quest = await testData.quest("Garden");
  const rite = await testData.rite("Garden rite");
  const message = "Order sunflower seeds";
  await logIn(page, account);
  await page.goto(`/quests/${quest.id}`);
  const perform = page.getByRole("button", {
    name: QUEST_OVERVIEW_COPY.performRiteOn("Tasks"),
  });
  await waitForHydrated(perform);
  await perform.click();
  const dialog = page.getByRole("dialog", {
    name: QUEST_OVERVIEW_COPY.performRite,
  });
  await dialog.getByRole("radio", { name: RITE_CHOICE }).check();
  await dialog
    .getByRole("button", { name: PERFORMANCE_COPY.start, exact: true })
    .click();
  const performance = page.getByRole("region", { name: rite.name });
  await performance
    .getByRole("textbox", { name: PERFORMANCE_COPY.message })
    .fill(message);
  const send = performance.getByRole("button", {
    name: PERFORMANCE_COPY.send,
    exact: true,
  });
  await send.click();
  await expect(performance.getByText("Noted.", { exact: true })).toBeVisible();
  await expect(
    performance.getByRole("button", {
      name: PERFORMANCE_COPY.stop,
      exact: true,
    }),
  ).toBeEnabled();
  await page.reload();

  await expect(performance.getByText(message, { exact: true })).toHaveCount(1);
  await expect(performance.getByText("Noted.", { exact: true })).toHaveCount(1);
  const tasks = page.getByRole("list", { name: "Tasks", exact: true });
  await expect(tasks.getByText(message, { exact: true })).toHaveCount(1);
});

test("use_case_quick_add", { tag: "@product-outcome" }, async ({
  account,
  page,
  testData,
}) => {
  const quest = await testData.quest("Pottery");
  await saveList(account.id, quest.id, {
    name: "Sketches",
    type: "quick-note",
  });
  const note = "Sketch the blue bowl";
  await logIn(page, account);
  await page.goto(`/quests/${quest.id}`);
  const panel = page.getByRole("button", { name: SITE_PANEL_COPY.title });
  await waitForHydrated(panel);
  await panel.click();
  await page
    .getByRole("button", { name: QUICK_ADD_COPY.panelItem, exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: QUICK_ADD_COPY.heading });
  await dialog
    .getByRole("combobox", { name: QUICK_ADD_COPY.listLabel })
    .selectOption({ label: "Sketches" });
  await dialog
    .getByRole("textbox", { name: QUICK_ADD_COPY.textLabel })
    .fill(note);
  const add = dialog.getByRole("button", {
    name: QUICK_ADD_COPY.save,
    exact: true,
  });
  await add.click();
  await expect(dialog.getByRole("status")).toHaveText(
    QUICK_ADD_COPY.savedToList(quest.name, "Sketches"),
  );
  await expect(add).toBeEnabled();
  await page.reload();
  const sketches = page.getByRole("list", { name: "Sketches", exact: true });
  await expect(sketches.getByText(note, { exact: true })).toHaveCount(1);
  const tasks = page.getByRole("list", { name: "Tasks", exact: true });
  await expect(tasks.getByText(note, { exact: true })).toHaveCount(0);
});

test("use_case_quest_lists", { tag: "@product-outcome" }, async ({
  account,
  page,
  testData,
}) => {
  const quest = await testData.quest("Travel");
  const task = await testData.task(quest, "Renew the passport");
  await saveList(account.id, quest.id, { name: "Errands", type: "task" });
  await logIn(page, account);
  await page.goto(`/quests/${quest.id}`);
  await page.getByRole("link", { name: TASKS_SECTION_LINK }).click();
  // The overview shows the same Tasks list and row, so the list page must
  // have replaced it before the row's menu opens, or the menu goes with it.
  const back = page.getByRole("link", {
    name: LIST_PAGE_COPY.back(quest.name),
  });
  await expect(back).toBeVisible();
  const tasks = page.getByRole("list", { name: "Tasks", exact: true });
  const taskRow = tasks.getByRole("listitem").filter({ hasText: task.text });
  const actions = taskRow.getByRole("button", {
    name: LISTS_COPY.actions("task"),
  });
  await waitForHydrated(actions);
  await actions.click();
  await page
    .getByRole("menuitem", { name: LISTS_COPY.moveInto("Errands") })
    .click();

  await expect(taskRow).toHaveCount(0);
  await back.click();
  const errands = page.getByRole("list", { name: "Errands", exact: true });
  const moved = errands.getByText(task.text, { exact: true });
  await expect(moved).toBeVisible();
  await page.reload();
  await expect(moved).toHaveCount(1);
  await expect(taskRow).toHaveCount(0);
});
