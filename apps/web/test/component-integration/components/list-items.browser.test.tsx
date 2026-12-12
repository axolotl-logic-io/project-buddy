import { afterEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { EditableScroll } from "@/components/editable-scroll.tsx";
import { LIST_ID } from "@/lists/list.ts";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { List } from "@/lists/list-store.ts";
import { CADENCES } from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import {
  boxOf,
  boxOfNow,
  NARROWEST_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { containing, named } from "../../support/stable/named.ts";

const QUEST_ID = questIdFixture();
const LIST: List = {
  id: LIST_ID.parse(crypto.randomUUID()),
  position: 0,
  name: "Morning",
  type: "task",
  version: 3,
};
const STRETCH = "Stretch for ten minutes";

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

function list(
  contents: readonly ListItem[],
  shown: List = LIST,
): React.JSX.Element {
  return (
    <EditableScroll
      view="page"
      questId={QUEST_ID}
      list={shown}
      contents={contents}
      moveQuests={[]}
    />
  );
}

function row(text: string): ReturnType<typeof page.getByRole> {
  return page.getByRole("listitem").filter({ hasText: text });
}

async function openMenu(text: string): Promise<void> {
  await row(text)
    .getByRole(...named("button", "Actions for this task"))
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

    test("a recurring task's actions menu offers Edit task", async () => {
      await render(list([task(STRETCH, 1, { recurring: true })]));
      await openMenu(STRETCH);
      const actions = page.getByRole("menu");

      await expect
        .element(
          actions.getByRole(
            ...named("menuitem", LISTS_COPY.editListItem("task")),
          ),
        )
        .toBeVisible();
      await expect
        .element(actions.getByRole(...named("menuitem", containing("Repeat "))))
        .not.toBeInTheDocument();
      await expect
        .element(actions.getByRole(...named("menuitem", "Make one-off")))
        .not.toBeInTheDocument();
    });

    test("a weekly task shows its cadence without a streak", async () => {
      const call = task("Call grandma", 1, {
        recurring: true,
        cadence: "weekly",
      });
      await render(list([call]));

      await expect
        .element(
          row("Call grandma").getByRole(
            ...named("img", CADENCE_COPY.repeats("weekly")),
          ),
        )
        .toBeVisible();
      expect(row("Call grandma").element()).not.toMatchTextContent("streak", {
        normalizeWhitespace: false,
      });
    });

    test("a plain imprint's editor has no Repeat picker", {
      tags: ["discoverability"],
    }, async () => {
      await render(
        list([task(STRETCH, 1, { taskNumber: null })], {
          ...LIST,
          type: "plain",
        }),
      );
      await row(STRETCH)
        .getByRole(...named("button", LISTS_COPY.actions("plain")))
        .click();
      const title = LISTS_COPY.editListItem("plain");
      await page.getByRole(...named("menuitem", title)).click();
      const dialog = page.getByRole(...named("dialog", title));

      await expect.element(dialog).toBeVisible();
      await expect
        .element(dialog.getByRole(...named("button", containing("Repeat:"))))
        .not.toBeInTheDocument();
    });
  });
});
