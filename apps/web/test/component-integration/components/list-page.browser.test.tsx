import { chooseOption } from "../../support/stable/combobox.browser.ts";
import { savedWithHistory } from "../lists/saved-list-change.ts";
// "use_case_quest_lists" in use-cases/lists.md, in the browser: a list's
// page searches and adds its items from one box, reorders items with the
// keyboard, shows done items under Done and keeps its settings in a dialog
// behind a gear.
// What each change saves is the server tests'.

import type { JSX } from "react";
import { describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { EditableScroll } from "@/components/editable-scroll.tsx";
import { LIST_ID } from "@/lists/list.ts";
import { saveListAction } from "@/lists/list-actions.ts";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { List } from "@/lists/list-store.ts";
import { EDITABLE_LIST_COPY } from "@/ui/copy/editable-list.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { REORDER_COPY } from "@/ui/copy/reorder.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import { tabForward } from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";

const QUEST_ID = questIdFixture();
const TASKS: List = {
  id: LIST_ID.parse(crypto.randomUUID()),
  position: 0,
  name: "Tasks",
  type: "task",
  version: 3,
};
const ERRANDS: List = {
  id: LIST_ID.parse(crypto.randomUUID()),
  position: 1,
  name: "Errands",
  type: "task",
  version: 1,
};
const PASSPORT = "Renew the passport";
const DENTIST = "Book the dentist";
const INK = "Order printer ink";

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

// Renewing the passport and booking the dentist are open; the ink is done.
const ITEMS = [PASSPORT, DENTIST, INK].map((text, index) =>
  task(text, index + 1, { checkedOff: text === INK }),
);

function shownList(contents: readonly ListItem[]): JSX.Element {
  return (
    <EditableScroll
      view="page"
      questId={QUEST_ID}
      list={TASKS}
      contents={contents}
      moveQuests={[
        {
          id: QUEST_ID,
          name: "Travel",
          active: true,
          sharing: { kind: "private" },
          nextTaskNumber: 4,
          today: "2026-12-01",
          lists: [ERRANDS],
        },
      ]}
      tallies={undefined}
      today={undefined}
    />
  );
}

async function renderPage(): Promise<void> {
  await render(shownList(ITEMS));
}

function rowId(text: string): ListItem["id"] {
  const item = ITEMS.find((each) => each.text === text);
  if (item === undefined) {
    throw new Error(`No fixture for ${text}`);
  }
  return item.id;
}

function searchBox(): ReturnType<typeof page.getByRole> {
  return page.getByRole(
    ...named("searchbox", LIST_PAGE_COPY.searchIn(TASKS.type, TASKS.name)),
  );
}

function row(text: string): ReturnType<typeof page.getByRole> {
  return page.getByRole("listitem").filter({ hasText: text });
}

describe("use_case_quest_lists", () => {
  test("the page names the list and shows done tasks under Done, open", async () => {
    await renderPage();

    await expect
      .element(page.getByRole(...named("heading", TASKS.name)))
      .toBeVisible();
    await expect
      .element(page.getByRole(...named("heading", `${LISTS_COPY.done} 1`)))
      .toBeVisible();

    const done = page.getByRole(...named("list", LISTS_COPY.done));

    await expect.element(done.getByText(INK)).toBeVisible();
  });

  test("opening a task by its text lets the writer cancel changes to text and cadence", {
    tags: ["keyboard-focus"],
  }, async () => {
    vi.mocked(changeListItemAction).mockClear();
    await renderPage();
    const opener = row(PASSPORT).getByRole(
      ...named(
        "button",
        EDITABLE_LIST_COPY.edit(LISTS_COPY.editListItem("task"), PASSPORT),
      ),
    );
    await opener.click();
    const dialog = page.getByRole(
      ...named("dialog", LISTS_COPY.editListItem("task")),
    );
    const text = dialog.getByRole("textbox");

    await expect.element(text).toHaveValue(PASSPORT);

    await text.fill("Pick up the passport");
    await dialog.getByRole(...named("button", "Repeat: One-off")).click();
    await page.getByRole(...named("menuitemradio", "Repeat weekly")).click();

    await expect
      .element(dialog.getByRole(...named("button", "Repeat: Weekly")))
      .toBeVisible();
    await expect.element(text).toHaveFocus();

    await dialog.getByRole(...named("button", LISTS_COPY.cancel)).click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(opener).toHaveFocus();

    await opener.click();

    await expect.element(text).toHaveValue(PASSPORT);
    await expect
      .element(dialog.getByRole(...named("button", "Repeat: One-off")))
      .toBeVisible();
    expect(changeListItemAction).not.toHaveBeenCalled();
  });

  test("the gear opens the list's settings in a dialog, and Escape closes it", {
    tags: ["discoverability", "keyboard-focus"],
  }, async () => {
    await renderPage();
    const gear = page.getByRole(...named("button", LISTS_COPY.settings));
    const dialog = page.getByRole(...named("dialog", LISTS_COPY.settings));

    await expect.element(dialog).not.toBeInTheDocument();

    await gear.click();

    await expect
      .element(dialog.getByRole(...named("form", LISTS_COPY.settings)))
      .toBeVisible();
    await expect
      .element(dialog.getByRole(...named("textbox", LISTS_COPY.fields.name)))
      .toHaveValue(TASKS.name);

    await userEvent.keyboard("{Escape}");

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(gear).toHaveFocus();
  });

  test("saving the settings closes the dialog and says the list was saved", {
    tags: ["feedback-recovery"],
  }, async () => {
    vi.mocked(saveListAction).mockResolvedValue({ saved: true });
    await renderPage();
    const gear = page.getByRole(...named("button", LISTS_COPY.settings));
    const dialog = page.getByRole(...named("dialog", LISTS_COPY.settings));
    await gear.click();
    await chooseOption(
      dialog.getByRole(...named("combobox", LISTS_COPY.fields.type)),
      LISTS_COPY.types.plain,
    );
    await dialog.getByRole(...named("button", LISTS_COPY.save)).click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(gear).toHaveFocus();
    await expect
      .element(page.getByRole("status").filter({ hasText: LISTS_COPY.saved }))
      .toBeInTheDocument();

    const [, sent] = vi.mocked(saveListAction).mock.lastCall ?? [];

    expect(sent?.get("listId")).toBe(TASKS.id);
    expect(sent?.get("type")).toBe("plain");
  });

  test("a refused save keeps the dialog open with the reason", {
    tags: ["feedback-recovery"],
  }, async () => {
    const refused = LISTS_COPY.nameTaken({
      questName: "Travel",
      listName: "Errands",
    });
    vi.mocked(saveListAction).mockResolvedValue({
      draft: { name: "Errands", type: "task" },
      error: refused,
    });
    await renderPage();
    await page.getByRole(...named("button", LISTS_COPY.settings)).click();
    const dialog = page.getByRole(...named("dialog", LISTS_COPY.settings));
    const name = dialog.getByRole(...named("textbox", LISTS_COPY.fields.name));
    await name.fill("Errands");
    await dialog.getByRole(...named("button", LISTS_COPY.save)).click();

    await expect.element(dialog.getByRole("alert")).toHaveTextContent(refused);
    await expect.element(name).toHaveValue("Errands");
  });

  test("typing narrows the list, marks each match and hides the drag handles", async () => {
    await renderPage();

    await expect
      .element(
        page.getByRole(...named("button", REORDER_COPY.reorder(PASSPORT))),
      )
      .toBeVisible();

    await searchBox().fill("passport");

    await expect.element(row(PASSPORT)).toBeVisible();
    await expect.element(row(DENTIST)).not.toBeInTheDocument();
    await expect
      .element(row(PASSPORT).getByText("passport", { exact: true }))
      .toBeVisible();
    await expect
      .element(
        page.getByRole(...named("button", REORDER_COPY.reorder(PASSPORT))),
      )
      .not.toBeInTheDocument();
    await expect
      .element(
        page.getByText(LIST_PAGE_COPY.matches(TASKS.type, 1, "passport")),
      )
      .toBeVisible();

    await searchBox().fill("zebra");

    await expect
      .element(page.getByText(LIST_PAGE_COPY.noMatch(TASKS.type, "zebra")))
      .toBeVisible();
  });

  test("arrow keys reorder a list item and leave focus on its handle", {
    tags: ["keyboard-focus"],
  }, async () => {
    const place = holdAction(vi.mocked(changeListItemAction));
    const view = await render(shownList(ITEMS));
    const handle = page.getByRole(
      ...named("button", REORDER_COPY.reorder(PASSPORT)),
    );
    const tasks = page.getByRole(...named("list", TASKS.name));
    row(PASSPORT).getByRole("checkbox").element().focus();
    await tabForward();
    await tabForward();

    await expect.element(handle).toHaveFocus();

    await userEvent.keyboard("{ArrowDown}");

    const ordered = [DENTIST, PASSPORT, INK].flatMap((text) =>
      ITEMS.filter((item) => item.text === text),
    );
    const announcement = page.getByText(REORDER_COPY.reordered);

    await expect(place.called).resolves.toStrictEqual([
      {
        questId: QUEST_ID,
        listId: TASKS.id,
        change: { kind: "place", id: rowId(PASSPORT), before: undefined },
      },
    ]);

    await view.rerender(shownList(ordered));
    place.answer({ kind: "saved" });

    await expect.element(announcement).toBeInTheDocument();
    await expect
      .poll(() =>
        tasks
          .getByRole("listitem")
          .elements()
          .map((item) => item.textContent),
      )
      .toStrictEqual([
        expect.stringContaining(DENTIST),
        expect.stringContaining(PASSPORT),
      ]);
    await expect
      .element(
        tasks.getByRole(...named("button", REORDER_COPY.reorder(DENTIST))),
      )
      .toBeVisible();
    await expect.element(handle).toHaveFocus();
  });

  test("adds the text as a new task on Enter and empties the box", async () => {
    const add = holdAction(vi.mocked(changeListItemAction));
    await renderPage();
    await searchBox().fill("Call the bank");
    await userEvent.keyboard("{Enter}");

    await expect(add.called).resolves.toStrictEqual([
      {
        questId: QUEST_ID,
        listId: TASKS.id,
        change: { kind: "add", text: "Call the bank" },
      },
    ]);
    expect(changeListItemAction).toHaveBeenCalledTimes(1);

    add.answer(savedWithHistory(QUEST_ID, TASKS.id, TASKS.version + 1));

    await expect.element(searchBox()).toHaveValue("");
    await expect
      .element(
        page.getByText(LIST_PAGE_COPY.added("Call the bank", TASKS.name)),
      )
      .toBeVisible();
  });

  test("a task already on the list, open or done, is not added again", {
    tags: ["feedback-recovery"],
  }, async () => {
    await renderPage();
    await searchBox().fill(PASSPORT.toUpperCase());

    await expect
      .element(page.getByText(LIST_PAGE_COPY.already(PASSPORT, false)))
      .toBeVisible();

    await userEvent.keyboard("{Enter}");

    await searchBox().fill(INK);

    await expect
      .element(page.getByText(LIST_PAGE_COPY.already(INK, true)))
      .toBeVisible();

    await userEvent.keyboard("{Enter}");

    expect(changeListItemAction).not.toHaveBeenCalled();
  });

  test("empties the box on Escape and shows the whole list again", {
    tags: ["keyboard-focus"],
  }, async () => {
    await renderPage();
    await searchBox().fill("passport");

    await expect.element(row(DENTIST)).not.toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    await expect.element(searchBox()).toHaveValue("");
    await expect.element(row(DENTIST)).toBeVisible();
  });
});
