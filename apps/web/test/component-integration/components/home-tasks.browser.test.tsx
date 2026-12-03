// "use_case_home_tasks": Home's open one-off tasks across quests, checked
// off in place, with Undo.

import { describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { HomeTasks } from "@/components/home-tasks.tsx";
import { LIST_ID } from "@/lists/list.ts";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import type { OneOffTask, TaskQuest } from "@/tasks/task-store.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import { named } from "../../support/stable/named.ts";

const POST = "Post the parcel";
const BANK = "Call the bank about the standing order";
const LIST = LIST_ID.parse("3c1b8f2e-6a4d-4f0e-9b7a-2d5c8e1f4a3b");
const POST_ID = LIST_ITEM_ID.parse("9a7e2c4b-1d3f-4b6a-8e0c-5f2d7a9b1c3e");
const BANK_TASK: OneOffTask = {
  id: LIST_ITEM_ID.parse("2b5d8e1f-4a7c-4d9b-8f3e-6c1a9d4b7e2f"),
  listId: LIST,
  text: BANK,
};

const ERRANDS: TaskQuest = {
  quest: {
    id: questIdFixture("1e4b7c2a-5d8f-4a3b-9c6e-0f2a4d6b8c1e"),
    name: "Errands",
  },
  tasks: [{ id: POST_ID, listId: LIST, text: POST }, BANK_TASK],
};

describe("use_case_home_tasks", () => {
  test("each quest links to itself above its open tasks, with their count", {
    tags: ["discoverability"],
  }, async () => {
    await render(<HomeTasks quests={[ERRANDS]} />);

    await expect
      .element(page.getByRole(...named("link", "Errands")))
      .toHaveAttribute("href", `/quests/${ERRANDS.quest.id}`);
    await expect.element(page.getByText(HOME_COPY.openCount(2))).toBeVisible();
    await expect
      .element(page.getByRole(...named("checkbox", POST)))
      .not.toBeChecked();
    await expect
      .element(page.getByRole(...named("checkbox", BANK)))
      .not.toBeChecked();
  });

  test("a task checked off leaves at once, says so, focus moves on, and Undo brings it back at once", {
    tags: ["feedback-recovery"],
  }, async () => {
    const changes = vi.mocked(changeListItemAction);
    const [checkOff, undo] = [holdAction(changes), holdAction(changes)];
    const screen = await render(<HomeTasks quests={[ERRANDS]} />);

    // From the keyboard, since WebKit doesn't focus a clicked checkbox.
    page
      .getByRole(...named("checkbox", POST))
      .element()
      .focus();
    await userEvent.keyboard(" ");

    await expect
      .element(page.getByRole(...named("checkbox", POST)))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole(...named("checkbox", BANK)))
      .toHaveFocus();
    await expect.element(page.getByText(LISTS_COPY.checkedOff)).toBeVisible();
    await expect(checkOff.called).resolves.toStrictEqual([
      {
        questId: ERRANDS.quest.id,
        listId: LIST,
        change: { kind: "check", id: POST_ID, checkedOff: true },
      },
    ]);

    // The saved check-off comes back with Home without the task.
    checkOff.answer({ kind: "saved", undoVersion: 1 });
    await screen.rerender(
      <HomeTasks quests={[{ ...ERRANDS, tasks: [BANK_TASK] }]} />,
    );

    await expect.element(page.getByText(LISTS_COPY.checkedOff)).toBeVisible();
    await expect
      .element(page.getByRole(...named("checkbox", POST)))
      .not.toBeInTheDocument();

    await page.getByRole(...named("button", LISTS_COPY.undo)).click();

    await expect(undo.called).resolves.toStrictEqual([
      {
        questId: ERRANDS.quest.id,
        listId: LIST,
        change: { kind: "check", id: POST_ID, checkedOff: false },
      },
    ]);

    const restoredTask = page.getByRole(...named("checkbox", POST));

    await expect.element(restoredTask).not.toBeChecked();
    await expect.element(page.getByText(LISTS_COPY.unchecked)).toBeVisible();
    await expect
      .element(page.getByRole(...named("button", LISTS_COPY.undo)))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole(...named("heading", HOME_COPY.tasksHeading)))
      .toHaveFocus();

    // Deliver the saved Home data while the Undo transition still holds.
    await screen.rerender(<HomeTasks quests={[ERRANDS]} />);
    const restoredCount = restoredTask.elements().length;

    undo.answer({ kind: "saved" });
    await screen.rerender(<HomeTasks quests={[ERRANDS]} />);

    expect(restoredCount).toBe(1);
    await expect.element(page.getByText(LISTS_COPY.unchecked)).toBeVisible();
    await expect.element(restoredTask).not.toBeChecked();
    await expect
      .element(page.getByRole(...named("heading", HOME_COPY.tasksHeading)))
      .toHaveFocus();
  });

  test("a check-off the server refuses brings the task back where it was and says why", {
    tags: ["feedback-recovery"],
  }, async () => {
    const checkOff = holdAction(vi.mocked(changeListItemAction));
    await render(<HomeTasks quests={[ERRANDS]} />);

    page
      .getByRole(...named("checkbox", POST))
      .element()
      .focus();
    await userEvent.keyboard(" ");

    await expect
      .element(page.getByRole(...named("checkbox", POST)))
      .not.toBeInTheDocument();

    checkOff.answer({ kind: "problem", text: LISTS_COPY.saveFailed });

    await expect.element(page.getByText(LISTS_COPY.saveFailed)).toBeVisible();
    await expect
      .element(page.getByText(LISTS_COPY.checkedOff))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole(...named("checkbox", POST)))
      .not.toBeChecked();

    // Back where it was: first, above the bank.
    const tasks = page.getByRole(...named("region", HOME_COPY.tasksHeading));

    await expect
      .poll(() =>
        tasks
          .getByRole("listitem")
          .elements()
          .map((item) => item.textContent),
      )
      .toStrictEqual([POST, BANK]);
    await expect
      .element(page.getByRole(...named("checkbox", BANK)))
      .toHaveFocus();
    await expect
      .element(page.getByRole(...named("button", LISTS_COPY.undo)))
      .not.toBeInTheDocument();
  });

  test("without an open one-off task there is nothing to do yet", {
    tags: ["discoverability"],
  }, async () => {
    await render(<HomeTasks quests={[]} />);

    await expect.element(page.getByText(HOME_COPY.noTasks)).toBeVisible();
  });
});
