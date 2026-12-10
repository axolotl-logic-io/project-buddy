// "use_case_home_streaks": Home's tables of streaks, one for each cadence,
// checked off in place in any of the last seven periods, before a task was
// added too.

import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { StreakTable } from "@/components/streak-table.tsx";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import { markTaskPeriodAction } from "@/streaks/streak-actions.ts";
import type { StreakTaskLists } from "@/streaks/streak-add-store.ts";
import type { StreakQuest } from "@/streaks/streak-store.ts";
import { CADENCES } from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import { containing, named } from "../../support/stable/named.ts";
import {
  SKETCH,
  STREAK_LIST_ID,
  STREAK_QUEST,
  STRETCH,
} from "../streaks/streak-quest-fixtures.ts";

const NO_LISTS = { choices: [], defaults: {} };
const TASK_LISTS: StreakTaskLists = {
  choices: [
    {
      questId: STREAK_QUEST.quest.id,
      questName: STREAK_QUEST.quest.name,
      id: STREAK_LIST_ID,
      name: "Tasks",
    },
  ],
  defaults: { daily: STREAK_LIST_ID },
};

const STREAK_UNIT = /[a-z]+/u;

const CALL = "Call grandma";
const REVIEW = "Review the budget";

// The quest with a weekly and a monthly task in place of its daily ones.
// Its today is Tuesday 24 November, in the week from Monday the 23rd.
const LONGER_QUEST: StreakQuest = {
  quest: {
    id: questIdFixture("9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d"),
    name: "Family",
  },
  history: {
    ...STREAK_QUEST.history,
    checkOffs: [
      { number: 3, dates: ["2026-11-12", "2026-11-20"] },
      { number: 4, dates: ["2026-10-31"] },
    ],
  },
  tasks: [
    {
      id: LIST_ITEM_ID.parse("2f0b8a64-6d1e-4c3a-9b7d-5e4f3a2b1c0d"),
      listId: STREAK_LIST_ID,
      number: 3,
      text: CALL,
      cadence: "weekly",
      done: false,
      createdAt: new Date("2026-10-01T09:00:00Z"),
    },
    {
      id: LIST_ITEM_ID.parse("7c6d5e4f-3a2b-4c1d-8e9f-0a1b2c3d4e5f"),
      listId: STREAK_LIST_ID,
      number: 4,
      text: REVIEW,
      cadence: "monthly",
      done: true,
      createdAt: new Date("2026-09-15T09:00:00Z"),
    },
  ],
};

function addDaily(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("button", HOME_COPY.addTask("daily")));
}

function taskField(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("textbox", HOME_COPY.taskField));
}

describe("use_case_home_add_recurring_task", () => {
  test("canceling discards the draft and restores focus to Add", {
    tags: ["keyboard-focus"],
  }, async () => {
    await render(
      <StreakTable quests={[STREAK_QUEST]} taskLists={TASK_LISTS} />,
    );
    await addDaily().click();
    await taskField().fill(CALL);
    const dialog = page.getByRole(
      ...named("dialog", HOME_COPY.addTask("daily")),
    );
    await dialog.getByRole(...named("button", HOME_COPY.cancel)).click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(addDaily()).toHaveFocus();

    await addDaily().click();

    await expect.element(taskField()).toHaveValue("");
  });

  test("choosing One-off saves the task without a repeating cadence", async () => {
    vi.mocked(changeListItemAction).mockResolvedValue({ kind: "saved" });
    await render(
      <StreakTable quests={[STREAK_QUEST]} taskLists={TASK_LISTS} />,
    );
    await addDaily().click();
    const dialog = page.getByRole(
      ...named("dialog", HOME_COPY.addTask("daily")),
    );
    await dialog
      .getByRole(
        ...named("button", CADENCE_COPY.menu(CADENCE_COPY.choice("daily"))),
      )
      .click();
    await page
      .getByRole(...named("menuitemradio", CADENCE_COPY.choice(undefined)))
      .click();
    await taskField().fill(CALL);
    await dialog.getByRole(...named("button", HOME_COPY.add)).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(changeListItemAction).toHaveBeenLastCalledWith({
      questId: STREAK_QUEST.quest.id,
      listId: STREAK_LIST_ID,
      change: { kind: "add", text: CALL, cadence: undefined },
    });
  });

  test("a refused add keeps the draft and announces the problem", {
    tags: ["feedback-recovery"],
  }, async () => {
    vi.mocked(changeListItemAction).mockResolvedValue({
      kind: "problem",
      text: LISTS_COPY.changeProblems.missing,
    });
    await render(
      <StreakTable quests={[STREAK_QUEST]} taskLists={TASK_LISTS} />,
    );
    await addDaily().click();
    await taskField().fill(CALL);
    await page.getByRole(...named("button", HOME_COPY.add)).click();

    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(LISTS_COPY.changeProblems.missing);
    await expect.element(taskField()).toHaveValue(CALL);
    await expect.element(taskField()).toHaveFocus();
  });
});

function square(
  task: string,
  period: string,
): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("button", HOME_COPY.square(task, period)));
}

describe("use_case_home_streaks", () => {
  test("the table links each quest and shows each task's week and streak", {
    tags: ["discoverability"],
  }, async () => {
    await render(<StreakTable quests={[STREAK_QUEST]} taskLists={NO_LISTS} />);

    const table = page.getByRole(
      ...named("table", CADENCE_COPY.words("daily").heading),
    );

    await expect.element(table).toBeVisible();
    // A cadence without a recurring task has no table.
    await expect
      .element(
        page.getByRole(...named("table", CADENCE_COPY.words("weekly").heading)),
      )
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole(...named("link", STREAK_QUEST.quest.name)))
      .toHaveAttribute("href", `/quests/${STREAK_QUEST.quest.id}`);
    await expect
      .element(page.getByRole(...named("rowheader", STRETCH)))
      .toBeVisible();
    await expect
      .element(square(STRETCH, "Tue 24 Nov"))
      .toHaveAttribute("aria-pressed", "true");
    await expect
      .element(square(SKETCH, "Mon 23 Nov"))
      .toHaveAttribute("aria-pressed", "false");
    await expect
      .element(square(SKETCH, "Tue 24 Nov"))
      .toHaveAccessibleName(`${SKETCH}, Tue 24 Nov`);
    await expect
      .element(square(STRETCH, "Tue 24 Nov"))
      .toHaveAccessibleName(`${STRETCH}, Tue 24 Nov`);
    await expect
      .element(square(STRETCH, "Fri 20 Nov"))
      .toHaveAttribute("aria-pressed", "false");
    // Sketch was added on Thursday the 19th, and Wednesday can still be
    // checked off.
    await expect
      .element(square(SKETCH, "Wed 18 Nov"))
      .toHaveAttribute("aria-pressed", "false");

    const stretchRow = page.getByRole(...named("row", containing(STRETCH)));

    await expect
      .element(stretchRow.getByRole(...named("cell", "4 days")))
      .toHaveTextContent("4days");
  });

  test.each([
    ["Tue 24 Nov", "Mon 23 Nov", changeListItemAction, "1day"],
    ["Mon 23 Nov", "Tue 24 Nov", markTaskPeriodAction, "2days"],
  ] as const)(
    "checking off %s changes only that period and updates the streak",
    async (period, other, action, streak) => {
      const saved = Promise.withResolvers<Awaited<ReturnType<typeof action>>>();
      vi.mocked(action).mockReturnValueOnce(saved.promise);
      await render(
        <StreakTable quests={[STREAK_QUEST]} taskLists={NO_LISTS} />,
      );

      await square(SKETCH, period).click();

      await expect
        .element(square(SKETCH, period))
        .toHaveAttribute("aria-pressed", "true");
      await expect
        .element(square(SKETCH, other))
        .toHaveAttribute("aria-pressed", "false");
      await expect
        .element(
          page
            .getByRole(...named("row", containing(SKETCH)))
            .getByRole(...named("cell", streak.replace(STREAK_UNIT, " $&"))),
        )
        .toHaveTextContent(streak);

      saved.resolve({ kind: "saved" });

      await expect
        .element(square(SKETCH, period))
        .toHaveAttribute("aria-pressed", "false");
    },
  );

  test("a day that can't be changed says so", {
    tags: ["discoverability"],
  }, async () => {
    vi.mocked(markTaskPeriodAction).mockResolvedValue({
      kind: "problem",
      text: HOME_COPY.markUnavailable,
    });
    await render(<StreakTable quests={[STREAK_QUEST]} taskLists={NO_LISTS} />);

    await square(STRETCH, "Wed 18 Nov").click();

    await expect
      .element(page.getByText(HOME_COPY.markUnavailable))
      .toBeVisible();
  });

  test("weekly and monthly tasks have their own tables, by week and by month", {
    tags: ["discoverability"],
  }, async () => {
    const mark = holdAction(vi.mocked(markTaskPeriodAction));
    await render(
      <StreakTable
        quests={[STREAK_QUEST, LONGER_QUEST]}
        taskLists={NO_LISTS}
      />,
    );

    const tables = page.getByRole("table");

    await expect.element(tables).toHaveLength(CADENCES.length);

    await expect
      .element(page.getByRole("heading", { level: 2 }))
      .toHaveLength(CADENCES.length);

    await Promise.all(
      ["Dailies", "Weeklies", "Monthlies"].map(async (name) => {
        await expect
          .element(page.getByRole(...named("heading", name, { level: 2 })))
          .toBeVisible();
        await expect
          .element(page.getByRole(...named("table", name)))
          .toBeVisible();
      }),
    );

    await expect
      .element(page.getByText(CADENCE_COPY.words("weekly").starts))
      .toBeVisible();

    const weeks = page.getByRole(
      ...named("table", CADENCE_COPY.words("weekly").heading),
    );

    await expect
      .element(weeks.getByRole(...named("columnheader", "Mon 23 Nov")))
      .toBeVisible();
    await expect
      .element(weeks.getByRole(...named("link", LONGER_QUEST.quest.name)))
      .toHaveAttribute("href", `/quests/${LONGER_QUEST.quest.id}`);

    const call = page.getByRole(...named("row", containing(CALL)));

    await expect
      .element(call.getByRole(...named("cell", "2 weeks")))
      .toHaveTextContent("2weeks");
    await expect
      .element(square(CALL, "week of Mon 16 Nov"))
      .toHaveAttribute("aria-pressed", "true");
    await expect
      .element(square(CALL, "week of Mon 23 Nov"))
      .toHaveAttribute("aria-pressed", "false");
    // Added on 15 September, and August, before it, can still be checked
    // off.
    await expect
      .element(square(REVIEW, "October 2026"))
      .toHaveAttribute("aria-pressed", "true");
    await expect
      .element(square(REVIEW, "August 2026"))
      .toHaveAttribute("aria-pressed", "false");

    const review = page.getByRole(...named("row", containing(REVIEW)));

    await expect
      .element(review.getByRole(...named("cell", "2 months")))
      .toHaveTextContent("2months");

    await square(CALL, "week of Mon 9 Nov").click();

    await expect(mark.called).resolves.toStrictEqual([
      {
        questId: LONGER_QUEST.quest.id,
        localDate: "2026-11-09",
        number: 3,
        done: false,
      },
    ]);
    expect(markTaskPeriodAction).toHaveBeenCalledTimes(1);
    expect(changeListItemAction).not.toHaveBeenCalled();

    mark.answer({ kind: "saved" });
  });

  test("without a recurring task there is nothing to count yet", async () => {
    expect.hasAssertions();

    await render(<StreakTable quests={[]} taskLists={NO_LISTS} />);

    await Promise.all(
      CADENCES.map(async (cadence) => {
        const section = page.getByRole(
          ...named("region", CADENCE_COPY.words(cadence).heading),
        );

        await expect
          .element(section.getByText(HOME_COPY.noTasks(cadence)))
          .toBeVisible();
        await expect
          .element(
            section.getByRole(...named("button", HOME_COPY.addTask(cadence))),
          )
          .not.toBeInTheDocument();
      }),
    );

    await expect.element(page.getByRole("table")).not.toBeInTheDocument();
  });
});
