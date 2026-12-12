// "use_case_split_list_item" in use-cases/lists.md, in the browser: a list
// item's menu opens the Split dialog, which shows the item, starts with two
// parts, takes more, and checks every part before it saves. What the split
// saves is the server tests'.

import { afterEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { EditableScroll } from "@/components/editable-scroll.tsx";
import { LIST_ID } from "@/lists/list.ts";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { List } from "@/lists/list-store.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import { pasteText } from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import { savedWithHistory } from "../lists/saved-list-change.ts";

const QUEST_ID = questIdFixture();
const LIST: List = {
  id: LIST_ID.parse(crypto.randomUUID()),
  position: 0,
  name: "Errands",
  type: "task",
  version: 3,
};
const status = page
  .getByRole(...named("form", LIST_PAGE_COPY.searchIn(LIST.type, LIST.name)))
  .getByRole("status");
const COPY = LISTS_COPY.split(LIST.type);
const SHOP = "Buy flour, yeast and salt";
// Parts beyond the two a split starts with, by number.
const THIRD = 3;
const FOURTH = 4;

function task(text: string, more: Partial<ListItem> = {}): ListItem {
  return {
    id: LIST_ITEM_ID.parse(crypto.randomUUID()),
    text,
    taskNumber: 1,
    checkedOff: false,
    recurring: false,
    day: null,
    cadence: "daily",
    createdAt: new Date("2026-11-10T08:00:00Z"),
    ...more,
  };
}

function list(contents: readonly ListItem[]): React.JSX.Element {
  return (
    <EditableScroll
      view="page"
      questId={QUEST_ID}
      list={LIST}
      contents={contents}
      moveQuests={[]}
    />
  );
}

function actions(): ReturnType<typeof page.getByRole> {
  return page
    .getByRole("listitem")
    .filter({ hasText: SHOP })
    .getByRole(...named("button", LISTS_COPY.actions(LIST.type)));
}

async function openSplit(): Promise<ReturnType<typeof page.getByRole>> {
  await actions().click();
  await page.getByRole(...named("menuitem", COPY.title)).click();
  return page.getByRole(...named("dialog", COPY.title));
}

function part(number: number): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("textbox", COPY.part(number)));
}

describe("list split", () => {
  afterEach(() => {
    vi.mocked(changeListItemAction).mockReset();
  });

  describe("use_case_split_list_item", () => {
    test("shows the task on Split, takes a part for each new task and saves them", async () => {
      vi.mocked(changeListItemAction).mockResolvedValue(
        savedWithHistory(QUEST_ID, LIST.id, LIST.version + 1),
      );
      const shop = task(SHOP);
      await render(list([shop]));

      const dialog = await openSplit();

      await expect.element(dialog.getByText(SHOP)).toBeVisible();
      await expect.element(part(1)).toHaveFocus();
      await expect.element(part(2)).toHaveValue("");
      await expect.element(part(THIRD)).not.toBeInTheDocument();

      await part(1).fill("Buy flour");
      await part(2).fill("Buy yeast");
      await dialog.getByRole(...named("button", COPY.addPart)).click();

      await expect.element(part(THIRD)).toHaveFocus();

      await userEvent.keyboard("Buy salt");
      await dialog.getByRole(...named("button", COPY.submit(THIRD))).click();

      expect(changeListItemAction).toHaveBeenCalledWith({
        questId: QUEST_ID,
        listId: LIST.id,
        change: {
          kind: "split",
          id: shop.id,
          texts: ["Buy flour", "Buy yeast", "Buy salt"],
        },
      });
      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(actions()).toHaveFocus();
      await expect
        .element(status)
        .toHaveTextContent(`Task split into ${THIRD} tasks.`);
    });

    test("an empty part is refused with the reason, and a part beyond two can go", {
      tags: ["feedback-recovery"],
    }, async () => {
      await render(list([task(SHOP)]));
      const dialog = await openSplit();

      await expect
        .element(dialog.getByRole(...named("button", COPY.removePart(2))))
        .not.toBeInTheDocument();

      await part(1).fill("Buy flour");
      await dialog.getByRole(...named("button", COPY.submit(2))).click();

      expect(changeListItemAction).not.toHaveBeenCalled();
      await expect.element(part(2)).toHaveFocus();
      await expect
        .element(part(2))
        .toHaveAccessibleDescription(LISTS_COPY.changeProblems["invalid-text"]);

      await dialog.getByRole(...named("button", COPY.addPart)).click();
      await dialog
        .getByRole(...named("button", COPY.removePart(THIRD)))
        .click();

      await expect.element(part(THIRD)).not.toBeInTheDocument();
      await expect.element(part(2)).toHaveFocus();
    });

    test("pasting several lines into a part makes a task of each", async () => {
      await render(list([task(SHOP)]));
      await openSplit();
      pasteText(part(1), "Buy flour\nBuy yeast\n\nBuy salt\n");

      await expect.element(part(1)).toHaveValue("Buy flour");
      await expect.element(part(2)).toHaveValue("Buy yeast");
      await expect.element(part(THIRD)).toHaveValue("Buy salt");
      await expect.element(part(FOURTH)).not.toBeInTheDocument();
      await expect.element(part(THIRD)).toHaveFocus();
    });

    test("closes the dialog on Escape without a change and returns focus", {
      tags: ["keyboard-focus"],
    }, async () => {
      await render(list([task(SHOP)]));
      const dialog = await openSplit();
      await part(1).fill("Buy flour");
      await userEvent.keyboard("{Escape}");

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(actions()).toHaveFocus();
      expect(changeListItemAction).not.toHaveBeenCalled();
    });

    test("a checked-off task offers no Split", {
      tags: ["discoverability"],
    }, async () => {
      await render(list([task(SHOP, { checkedOff: true })]));
      await actions().click();

      await expect
        .element(
          page.getByRole(
            ...named("menuitem", LISTS_COPY.removeListItem(LIST.type)),
          ),
        )
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("menuitem", COPY.title)))
        .not.toBeInTheDocument();
    });
  });
});
