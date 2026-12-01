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
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import {
  check,
  click,
  fill,
  open,
  revisit,
  select,
} from "../support/stable/playwright.ts";
import { signInLinkIn, waitForEmailsTo } from "./outbox.ts";

const RITE_CHOICE = /^Garden rite/u;
const TASKS_SECTION_LINK = /^Tasks /u;

test("use_case_join_quest_by_link", { tag: "@product-outcome" }, async ({
  account,
  newDevice,
  otherAccount,
  page,
  testData,
}) => {
  const quest = await testData.quest("Shared garden");
  await logIn(page, account, `/quests/${quest.id}?section=members`);
  await fill(
    page.getByRole("textbox", { name: QUEST_MEMBERS_COPY.emailLabel }),
    otherAccount.email,
  );
  await click(
    page.getByRole("button", { name: QUEST_MEMBERS_COPY.invite, exact: true }),
  );
  const [email] = await waitForEmailsTo(otherAccount.email, 1);
  const invitee = await newDevice();
  const joinedPage = await invitee.newPage();
  await open(joinedPage, signInLinkIn(email));
  const accept = joinedPage.getByRole("button", {
    name: LINK_PAGE_COPY.continue,
  });
  await click(accept);
  await expect(joinedPage).toHaveURL(`/quests/${quest.id}`);
  const heading = joinedPage.getByRole("heading", {
    name: quest.name,
    level: 1,
    exact: true,
  });
  await expect(heading).toBeVisible();
  await revisit(joinedPage, "reload");
  await expect(heading).toBeVisible();
});

test("use_case_send_message", { tag: "@product-outcome" }, async ({
  account,
  page,
  testData,
}) => {
  const quest = await testData.quest("Garden");
  const rite = await testData.rite("Garden rite");
  const message = "Order sunflower seeds";
  await logIn(page, account, `/quests/${quest.id}`);
  const perform = page.getByRole("button", {
    name: QUEST_OVERVIEW_COPY.performRiteOn("Tasks"),
  });
  await click(perform);
  const dialog = page.getByRole("dialog", {
    name: QUEST_OVERVIEW_COPY.performRite,
  });
  await check(dialog.getByRole("radio", { name: RITE_CHOICE }));
  await click(
    dialog.getByRole("button", { name: PERFORMANCE_COPY.start, exact: true }),
  );
  const performance = page.getByRole("region", { name: rite.name });
  await fill(
    performance.getByRole("textbox", { name: PERFORMANCE_COPY.message }),
    message,
  );
  const send = performance.getByRole("button", {
    name: PERFORMANCE_COPY.send,
    exact: true,
  });
  await click(send);
  await expect(performance.getByText("Noted.", { exact: true })).toBeVisible();
  await expect(
    performance.getByRole("button", {
      name: PERFORMANCE_COPY.stop,
      exact: true,
    }),
  ).toBeEnabled();
  await revisit(page, "reload");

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
  await logIn(page, account, `/quests/${quest.id}`);
  const panel = page.getByRole("button", { name: SITE_PANEL_COPY.title });
  await click(panel);
  await click(
    page.getByRole("button", { name: QUICK_ADD_COPY.panelItem, exact: true }),
  );
  const dialog = page.getByRole("dialog", { name: QUICK_ADD_COPY.heading });
  await select(
    dialog.getByRole("combobox", { name: QUICK_ADD_COPY.listLabel }),
    { label: "Sketches" },
  );
  await fill(
    dialog.getByRole("textbox", { name: QUICK_ADD_COPY.textLabel }),
    note,
  );
  const add = dialog.getByRole("button", {
    name: QUICK_ADD_COPY.save,
    exact: true,
  });
  await click(add);
  await expect(dialog.getByRole("status")).toHaveText(
    QUICK_ADD_COPY.savedToList(quest.name, "Sketches"),
  );
  await expect(add).toBeEnabled();
  await revisit(page, "reload");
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
  await logIn(page, account, `/quests/${quest.id}`);
  await click(page.getByRole("link", { name: TASKS_SECTION_LINK }));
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
  await click(actions);
  await click(
    page.getByRole("menuitem", { name: LISTS_COPY.moveInto("Errands") }),
  );

  await expect(taskRow).toHaveCount(0);
  await click(back);
  const errands = page.getByRole("list", { name: "Errands", exact: true });
  const moved = errands.getByText(task.text, { exact: true });
  await expect(moved).toBeVisible();
  await revisit(page, "reload");
  await expect(moved).toHaveCount(1);
  await expect(taskRow).toHaveCount(0);
});
