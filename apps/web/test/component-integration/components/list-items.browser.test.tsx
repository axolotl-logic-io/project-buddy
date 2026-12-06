// "use_case_recurring_tasks" and "use_case_daily_streaks" in
// use-cases/tasks.md, in the browser: a task's menu in any quest's task list
// makes it recurring, and a recurring task shows its streak under its text.
// What the change saves, and how midnight unchecks a recurring task, are the
// server tests'.

import { afterEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { ListItems } from "@/components/list-items.tsx";
import { LIST_ID } from "@/lists/list.ts";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { List } from "@/lists/list-store.ts";
import {
  CADENCES,
  type LocalDate,
  type TaskHistory,
} from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { EDITABLE_LIST_COPY } from "@/ui/copy/editable-list.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import {
  boxOf,
  boxOfNow,
  NARROWEST_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";

const QUEST_ID = questIdFixture();
const LIST: List = {
  id: LIST_ID.parse(crypto.randomUUID()),
  position: 0,
  name: "Morning",
  type: "task",
  version: 3,
};
const STRETCH = "Stretch for ten minutes";
const WATER = "Water the plants";

function task(
  text: string,
  taskNumber: number,
  more: Partial<ListItem> = {},
): ListItem {
  return {
    id: LIST_ITEM_ID.parse(crypto.randomUUID()),
    text,
    taskNumber,
    checkedOff: false,
    recurring: false,
    day: null,
    cadence: "daily",
    createdAt: new Date("2026-11-10T08:00:00Z"),
    ...more,
  };
}

const TODAY = "2026-11-20";

// The quest's history, with the dates someone checked the stretch off.
function history(stretchDates: readonly LocalDate[] = []): TaskHistory {
  return {
    today: TODAY,
    timeZone: "UTC",
    checkOffs: [{ number: 1, dates: stretchDates }],
  };
}

function list(
  contents: readonly ListItem[],
  checkOffs?: TaskHistory,
  shown: List = LIST,
): React.JSX.Element {
  return (
    <ListItems
      questId={QUEST_ID}
      list={shown}
      contents={contents}
      destinations={[]}
      history={checkOffs}
    />
  );
}

function row(text: string): ReturnType<typeof page.getByRole> {
  return page.getByRole("listitem").filter({ hasText: text });
}

async function openMenu(text: string): Promise<void> {
  await row(text)
    .getByRole(...named("button", LISTS_COPY.actions(LIST.type)))
    .click();
}

describe("list items", () => {
  afterEach(() => {
    vi.mocked(changeListItemAction).mockReset();
  });

  describe("use_case_recurring_tasks", () => {
    test("the search box's cadence menu works with the keyboard", {
      tags: ["keyboard-focus"],
    }, async () => {
      await render(list([]));
      const field = page.getByRole("searchbox");
      const oneOff = page.getByRole(...named("button", "Repeat: One-off"));
      await field.fill(STRETCH);
      await userEvent.keyboard("{Tab}");
      await userEvent.keyboard("{ArrowDown}");

      await expect
        .element(page.getByRole(...named("menuitemradio", "One-off")))
        .toHaveFocus();
      await expect
        .element(page.getByRole(...named("menuitemradio", "One-off")))
        .toBeChecked();

      await userEvent.keyboard("{Escape}");

      await expect.element(oneOff).toHaveFocus();

      await userEvent.keyboard("{ArrowDown}");
      await userEvent.keyboard("{ArrowDown}");
      await userEvent.keyboard("{Enter}");

      const daily = page.getByRole(...named("button", "Repeat: Daily"));

      await expect.element(daily).toHaveTextContent("Daily");
      await expect.element(field).toHaveFocus();
      await expect
        .element(field)
        .toHaveAccessibleDescription(
          `Enter adds “${STRETCH}” as a new task that repeats daily.`,
        );

      await userEvent.keyboard("{Escape}");

      await expect.element(field).toHaveValue("");

      await daily.click();

      await expect
        .element(page.getByRole(...named("menuitemradio", "Repeat daily")))
        .toBeChecked();
    });

    test("a matching task keeps its cadence", {
      tags: ["feedback-recovery"],
    }, async () => {
      await render(
        list([task(STRETCH, 1, { recurring: true, cadence: "weekly" })]),
      );
      await page.getByRole(...named("button", "Repeat: One-off")).click();
      await page.getByRole(...named("menuitemradio", "Repeat daily")).click();
      const field = page.getByRole("searchbox");
      await field.fill(STRETCH);
      await userEvent.keyboard("{Enter}");

      await expect
        .element(field)
        .toHaveAccessibleDescription(LIST_PAGE_COPY.already(STRETCH, false));
      await expect
        .element(row(STRETCH).getByRole(...named("img", "Repeats weekly")))
        .toBeVisible();
      expect(changeListItemAction).not.toHaveBeenCalled();
    });

    test("the longest cadence and its choices fit at 320 px", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(NARROWEST_VIEWPORT);
      await render(list([]));
      await page.getByRole(...named("button", "Repeat: One-off")).click();
      await page.getByRole(...named("menuitemradio", "Repeat monthly")).click();
      const button = page.getByRole(...named("button", "Repeat: Monthly"));
      const field = await boxOf(page.getByRole("searchbox"));
      const cadence = await boxOf(button);
      const add = await boxOf(
        page.getByRole(...named("button", LIST_PAGE_COPY.add)),
      );

      expect(cadence.top).toBeGreaterThanOrEqual(field.bottom);
      expect(cadence.top).toBe(add.top);

      await button.click();
      const menu = page.getByRole("menu");
      const { left, right } = await boxOf(menu);
      const choices = menu.getByRole("menuitemradio").elements();

      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(NARROWEST_VIEWPORT.width);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        NARROWEST_VIEWPORT.width,
      );
      expect(choices).toHaveLength(CADENCES.length + 1);
      expect(
        Math.min(...choices.map((choice) => boxOfNow(choice).height)),
      ).toBeGreaterThanOrEqual(add.height);
    });

    test("a task's menu makes it recurring, with Undo, and back to one-off", {
      tags: ["feedback-recovery"],
    }, async () => {
      vi.mocked(changeListItemAction).mockResolvedValue({
        kind: "saved",
        undoVersion: LIST.version + 1,
      });
      const stretch = task(STRETCH, 1);
      const screen = await render(list([stretch, task(WATER, 2)], history()));

      await expect
        .element(
          row(STRETCH).getByRole(
            ...named("img", CADENCE_COPY.repeats("daily")),
          ),
        )
        .not.toBeInTheDocument();

      await openMenu(STRETCH);

      await expect
        .element(page.getByRole(...named("menuitem", LISTS_COPY.makeOneOff)))
        .not.toBeInTheDocument();

      await page
        .getByRole(...named("menuitem", CADENCE_COPY.repeat("daily")))
        .click();

      expect(changeListItemAction).toHaveBeenCalledWith({
        questId: QUEST_ID,
        listId: LIST.id,
        change: { kind: "recurring", id: stretch.id, cadence: "daily" },
      });
      await expect
        .element(page.getByRole("status"))
        .toHaveTextContent(LISTS_COPY.savedChange);
      await expect
        .element(page.getByRole(...named("button", LISTS_COPY.undo)))
        .toBeVisible();

      // The server refreshes the page with the saved task.
      await screen.rerender(
        list([{ ...stretch, recurring: true }, task(WATER, 2)], history()),
      );

      await expect
        .element(
          row(STRETCH).getByRole(
            ...named("img", CADENCE_COPY.repeats("daily")),
          ),
        )
        .toBeVisible();
      await expect
        .element(
          row(WATER).getByRole(...named("img", CADENCE_COPY.repeats("daily"))),
        )
        .not.toBeInTheDocument();

      // A daily task offers the other cadences and one-off, not daily again.
      await openMenu(STRETCH);

      await expect
        .element(
          page.getByRole(...named("menuitem", CADENCE_COPY.repeat("daily"))),
        )
        .not.toBeInTheDocument();

      await page
        .getByRole(...named("menuitem", CADENCE_COPY.repeat("weekly")))
        .click();

      expect(changeListItemAction).toHaveBeenLastCalledWith({
        questId: QUEST_ID,
        listId: LIST.id,
        change: { kind: "recurring", id: stretch.id, cadence: "weekly" },
      });

      await openMenu(STRETCH);
      await page.getByRole(...named("menuitem", LISTS_COPY.makeOneOff)).click();

      expect(changeListItemAction).toHaveBeenLastCalledWith({
        questId: QUEST_ID,
        listId: LIST.id,
        change: { kind: "recurring", id: stretch.id, cadence: null },
      });
    });

    test("a weekly task's icon and streak count weeks", async () => {
      const call = task("Call grandma", 1, {
        recurring: true,
        cadence: "weekly",
      });
      // Today, Friday 20 November, is in the week from Monday the 16th.
      await render(list([call], history(["2026-11-04", "2026-11-13"])));

      await expect
        .element(
          row("Call grandma").getByRole(
            ...named("img", CADENCE_COPY.repeats("weekly")),
          ),
        )
        .toBeVisible();
      await expect
        .element(
          row("Call grandma").getByText(
            "2-week streak. Check it off to make it 3.",
          ),
        )
        .toBeVisible();
    });

    test("a list other than a task list has no Repeat choices", {
      tags: ["discoverability"],
    }, async () => {
      await render(
        list([task(STRETCH, 1, { taskNumber: null })], undefined, {
          ...LIST,
          type: "plain",
        }),
      );
      await row(STRETCH)
        .getByRole(...named("button", LISTS_COPY.actions("plain")))
        .click();

      await expect
        .element(
          page.getByRole(
            ...named("menuitem", LISTS_COPY.removeListItem("plain")),
          ),
        )
        .toBeVisible();
      await expect
        .element(
          page.getByRole(...named("menuitem", CADENCE_COPY.repeat("daily"))),
        )
        .not.toBeInTheDocument();
    });
  });

  describe("use_case_daily_streaks", () => {
    test("a recurring task's streak shows under its text and says what checking it off does", {
      tags: ["discoverability"],
    }, async () => {
      const stretch = task(STRETCH, 1, { recurring: true });
      const days = history([
        "2026-11-16",
        "2026-11-17",
        "2026-11-18",
        "2026-11-19",
      ]);
      const screen = await render(list([stretch, task(WATER, 2)], days));
      const note = row(STRETCH).getByText(
        "4-day streak. Check it off to make it 5.",
      );

      await expect.element(note).toBeVisible();

      const text = row(STRETCH).getByRole(
        ...named(
          "button",
          EDITABLE_LIST_COPY.edit(LISTS_COPY.editListItem(LIST.type), STRETCH),
        ),
      );

      expect((await boxOf(note)).top).toBeGreaterThanOrEqual(
        boxOfNow(text).bottom,
      );
      // A one-off task has no streak.
      expect(row(WATER).element()).not.toMatchTextContent("streak", {
        normalizeWhitespace: false,
      });

      // Checked off, the current day counts.
      await screen.rerender(
        list([{ ...stretch, checkedOff: true }, task(WATER, 2)], days),
      );

      await expect
        .element(row(STRETCH).getByText("5-day streak.", { exact: true }))
        .toBeVisible();
    });

    test("a missed day ends the streak, which starts again from today", async () => {
      const stretch = task(STRETCH, 1, { recurring: true });
      await render(list([stretch], history(["2026-11-17", "2026-11-18"])));

      await expect
        .element(row(STRETCH).getByText("Check it off to start a streak."))
        .toBeVisible();
    });

    test("checked off yesterday, the streak counts it until today's is done", async () => {
      const stretch = task(STRETCH, 1, { recurring: true });
      await render(list([stretch], history(["2026-11-18", "2026-11-19"])));

      await expect
        .element(
          row(STRETCH).getByText("2-day streak. Check it off to make it 3."),
        )
        .toBeVisible();
    });

    test("without a history, a recurring task shows its repeat icon alone", {
      tags: ["discoverability"],
    }, async () => {
      await render(list([task(STRETCH, 1, { recurring: true })]));

      await expect
        .element(
          row(STRETCH).getByRole(
            ...named("img", CADENCE_COPY.repeats("daily")),
          ),
        )
        .toBeVisible();
      expect(row(STRETCH).element()).not.toMatchTextContent("streak", {
        normalizeWhitespace: false,
      });
    });
  });
});
