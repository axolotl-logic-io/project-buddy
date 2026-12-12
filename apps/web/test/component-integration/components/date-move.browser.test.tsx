// "use_case_date_lists" in use-cases/lists.md, in the browser: a list
// item moved to a Dates list opens a dialog that chooses its day, and
// saves the move with it; Cancel moves nothing. A date moved from one
// Dates list to another keeps its day and moves at once. What the move saves is the
// server tests'. Today is the issue's Background's, Monday 30 November 2026.

import { afterEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { dayWords } from "@/components/date-words.ts";
import { EditableScroll } from "@/components/editable-scroll.tsx";
import { LIST_ID } from "@/lists/list.ts";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { List } from "@/lists/list-store.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import { chooseOption } from "../../support/stable/combobox.browser.ts";
import { named } from "../../support/stable/named.ts";
import { savedWithHistory } from "../lists/saved-list-change.ts";

const QUEST_ID = questIdFixture();
const TODAY = "2026-11-30";
const IDEAS: List = {
  id: LIST_ID.parse("4b8d2f6a-1c3e-4a7b-9d5f-0e2c4a6b8d1f"),
  position: 0,
  name: "Ideas",
  type: "plain",
  version: 2,
};
const DEADLINES: List = {
  id: LIST_ID.parse("9e1c5a3d-7b2f-4d6e-8a0c-3f5b7d9e1a2c"),
  position: 1,
  name: "Deadlines",
  type: "date",
  version: 4,
};
const ABSTRACT: ListItem = {
  id: LIST_ITEM_ID.parse("1f3a5c7e-9b2d-4f6a-8c0e-2d4f6a8c0e1b"),
  text: "Conference abstract due",
  taskNumber: null,
  checkedOff: false,
  recurring: false,
  day: null,
  cadence: "daily",
  createdAt: new Date("2026-11-10T08:00:00Z"),
};

const BIRTHDAYS: List = {
  id: LIST_ID.parse("2c4e6a8b-0d1f-4a3c-9e5b-7d9f1b3d5e7a"),
  position: 2,
  name: "Birthdays",
  type: "date",
  version: 1,
};
const DATED: ListItem = { ...ABSTRACT, day: "2026-12-03" };

const dialog = page.getByRole(
  ...named("dialog", LISTS_COPY.chooseMoveDay(DEADLINES.name)),
);

function dayButton(day: string): ReturnType<typeof page.getByRole> {
  return dialog.getByRole(...named("button", dayWords(day, TODAY).name));
}

async function moveToDeadlines(): Promise<void> {
  await render(
    <EditableScroll
      view="page"
      questId={QUEST_ID}
      list={IDEAS}
      contents={[ABSTRACT]}
      moveQuests={[
        {
          id: QUEST_ID,
          name: "Thesis",
          active: true,
          sharing: { kind: "private" },
          nextTaskNumber: 1,
          today: TODAY,
          lists: [IDEAS, DEADLINES],
        },
      ]}
      today={TODAY}
    />,
  );
  await page
    .getByRole("listitem")
    .filter({ hasText: ABSTRACT.text })
    .getByRole(...named("button", LISTS_COPY.actions("date")))
    .click();
  await page
    .getByRole(...named("menuitem", LISTS_COPY.move("date").menu))
    .click();
  await page
    .getByRole(...named("button", LISTS_COPY.move("date").title))
    .click();
}

describe("date move", () => {
  afterEach(() => {
    vi.mocked(changeListItemAction).mockReset();
  });

  describe("use_case_date_lists: moving into a Dates list", () => {
    test("asks for the day when moving to a Dates list, offers today first and moves the list item with the chosen day", async () => {
      await moveToDeadlines();

      await expect.element(dialog).toBeVisible();
      await expect.element(dialog.getByText(ABSTRACT.text)).toBeVisible();
      await expect
        .element(dialog.getByRole(...named("textbox", DATES_COPY.dialog.text)))
        .not.toBeInTheDocument();
      await expect.element(dayButton(TODAY)).toHaveFocus();

      await dayButton("2026-12-03").click();
      const move = holdAction(vi.mocked(changeListItemAction));
      await dialog
        .getByRole(...named("button", DATES_COPY.dialog.save))
        .click();

      await expect(move.called).resolves.toStrictEqual([
        {
          questId: QUEST_ID,
          listId: IDEAS.id,
          change: {
            kind: "move",
            id: ABSTRACT.id,
            destination: DEADLINES.id,
            destinationQuest: QUEST_ID,
            day: "2026-12-03",
          },
        },
      ]);

      move.answer(savedWithHistory(QUEST_ID, IDEAS.id, IDEAS.version + 1));

      await expect.element(dialog).not.toBeInTheDocument();
      await expect
        .element(
          page
            .getByRole(
              ...named("form", LIST_PAGE_COPY.searchIn(IDEAS.type, IDEAS.name)),
            )
            .getByRole("status"),
        )
        .toHaveTextContent(
          DATES_COPY.moved(
            ABSTRACT.text,
            DEADLINES.name,
            dayWords("2026-12-03", TODAY).inStatus,
          ),
        );
    });

    test("keeps the chosen day after a refusal and reports it only in the dialog", {
      tags: ["feedback-recovery"],
    }, async () => {
      await moveToDeadlines();
      await dayButton("2026-12-03").click();
      const submit = dialog.getByRole(
        ...named("button", DATES_COPY.dialog.save),
      );
      const move = holdAction(vi.mocked(changeListItemAction));
      await submit.click();
      const request = await move.called;
      move.answer({ kind: "problem", text: "The scroll changed. Try again." });

      await expect
        .element(dialog.getByRole("alert"))
        .toHaveTextContent("The scroll changed. Try again.");
      expect(
        page.getByRole("alert", { includeHidden: true }).elements(),
      ).toHaveLength(1);

      const retry = holdAction(vi.mocked(changeListItemAction));
      await submit.click();

      await expect(retry.called).resolves.toStrictEqual(request);

      retry.answer(savedWithHistory(QUEST_ID, IDEAS.id, IDEAS.version + 1));

      await expect.element(dialog).not.toBeInTheDocument();
      await expect
        .element(page.getByRole(...named("button", LISTS_COPY.undo)))
        .toBeVisible();
    });

    test("moves a date from another Dates list at once, keeping its day", async () => {
      await render(
        <EditableScroll
          view="page"
          questId={QUEST_ID}
          list={DEADLINES}
          contents={[DATED]}
          moveQuests={[
            {
              id: QUEST_ID,
              name: "Thesis",
              active: true,
              sharing: { kind: "private" },
              nextTaskNumber: 1,
              today: TODAY,
              lists: [DEADLINES, BIRTHDAYS],
            },
          ]}
          today={TODAY}
        />,
      );
      const move = holdAction(vi.mocked(changeListItemAction));
      await page
        .getByRole("listitem")
        .filter({ hasText: DATED.text })
        .getByRole(...named("button", LISTS_COPY.actions("date")))
        .click();
      await page
        .getByRole(...named("menuitem", LISTS_COPY.move("date").menu))
        .click();
      await page
        .getByRole(...named("button", LISTS_COPY.move("date").title))
        .click();

      await expect(move.called).resolves.toStrictEqual([
        {
          questId: QUEST_ID,
          listId: DEADLINES.id,
          change: {
            kind: "move",
            id: DATED.id,
            destination: BIRTHDAYS.id,
            destinationQuest: QUEST_ID,
          },
        },
      ]);

      move.answer(
        savedWithHistory(QUEST_ID, DEADLINES.id, DEADLINES.version + 1),
      );

      await expect
        .element(
          page.getByRole(
            ...named("dialog", LISTS_COPY.chooseMoveDay(BIRTHDAYS.name)),
          ),
        )
        .not.toBeInTheDocument();
    });

    test("leaves the list item in place on Cancel", {
      tags: ["feedback-recovery"],
    }, async () => {
      await moveToDeadlines();

      await expect.element(dialog).toBeVisible();

      await dialog
        .getByRole(...named("button", DATES_COPY.dialog.cancel))
        .click();

      await expect.element(dialog).not.toBeInTheDocument();
      expect(changeListItemAction).not.toHaveBeenCalled();
      await expect
        .element(page.getByRole("listitem").filter({ hasText: ABSTRACT.text }))
        .toBeVisible();
    });

    test("keeps the move dialog and destination after refusal, then closes with Undo on retry", {
      tags: ["feedback-recovery"],
    }, async () => {
      await render(
        <EditableScroll
          view="page"
          questId={QUEST_ID}
          list={DEADLINES}
          contents={[DATED]}
          moveQuests={[
            {
              id: QUEST_ID,
              name: "Thesis",
              active: true,
              sharing: { kind: "private" },
              nextTaskNumber: 1,
              today: TODAY,
              lists: [DEADLINES, BIRTHDAYS],
            },
          ]}
          today={TODAY}
        />,
      );
      await page
        .getByRole("listitem")
        .filter({ hasText: DATED.text })
        .getByRole(...named("button", LISTS_COPY.actions("date")))
        .click();
      await page
        .getByRole(...named("menuitem", LISTS_COPY.move("date").menu))
        .click();
      await page
        .getByRole(...named("button", LISTS_COPY.move("date").title))
        .click();

      const moveDialog = page.getByRole(
        ...named("dialog", LISTS_COPY.move("date").title),
      );
      const destination = moveDialog.getByRole(
        ...named("combobox", LISTS_COPY.fields.list),
      );
      await chooseOption(destination, BIRTHDAYS.name);
      const submit = moveDialog.getByRole(
        ...named("button", LISTS_COPY.move("date").title),
      );
      const first = holdAction(vi.mocked(changeListItemAction));
      await submit.click();

      await expect(first.called).resolves.toStrictEqual([
        {
          questId: QUEST_ID,
          listId: DEADLINES.id,
          change: {
            kind: "move",
            id: DATED.id,
            destination: BIRTHDAYS.id,
            destinationQuest: QUEST_ID,
          },
        },
      ]);

      first.answer({ kind: "problem", text: "The scroll changed. Try again." });

      await expect
        .element(moveDialog.getByRole("alert"))
        .toHaveTextContent("The scroll changed. Try again.");
      await expect.element(destination).toHaveValue(BIRTHDAYS.name);
      await expect.element(moveDialog).toBeVisible();

      const retry = holdAction(vi.mocked(changeListItemAction));
      await submit.click();

      await expect(retry.called).resolves.toStrictEqual([
        {
          questId: QUEST_ID,
          listId: DEADLINES.id,
          change: {
            kind: "move",
            id: DATED.id,
            destination: BIRTHDAYS.id,
            destinationQuest: QUEST_ID,
          },
        },
      ]);

      retry.answer({
        ...savedWithHistory(QUEST_ID, DEADLINES.id, DEADLINES.version + 1),
        message: LISTS_COPY.movedHere(BIRTHDAYS.name),
      });

      await expect.element(moveDialog).not.toBeInTheDocument();
      await expect.element(submit).not.toBeInTheDocument();
      await expect
        .element(
          page
            .getByRole(
              ...named(
                "form",
                LIST_PAGE_COPY.searchIn(DEADLINES.type, DEADLINES.name),
              ),
            )
            .getByRole("status"),
        )
        .toHaveTextContent(LISTS_COPY.movedHere(BIRTHDAYS.name));
      await expect
        .element(page.getByRole(...named("button", LISTS_COPY.undo)))
        .toBeVisible();
    });
  });
});
