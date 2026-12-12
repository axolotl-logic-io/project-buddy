// "use_case_tally_lists" in the browser: a tally list shows each tally as a
// counter card, with Increment and Edit today each opening a number field.
// What they save is the server tests'.

import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { EditableScroll } from "@/components/editable-scroll.tsx";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { List } from "@/lists/list-store.ts";
import { TALLY_DAYS } from "@/tallies/tally.ts";
import {
  incrementTallyAction,
  setTallyDayAction,
} from "@/tallies/tally-actions.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { TALLIES_COPY } from "@/ui/copy/tallies.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import { named } from "../../support/stable/named.ts";
import {
  BOOKS,
  TALLY_LIST_ID,
  TALLY_QUEST,
  WORDS,
  WORDS_ID,
} from "../tallies/tally-quest-fixtures.ts";

const LIST: List = {
  id: TALLY_LIST_ID,
  position: 1,
  name: "Counts",
  type: "tally",
  version: 2,
};
const status = page
  .getByRole(...named("form", LIST_PAGE_COPY.searchIn(LIST.type, LIST.name)))
  .getByRole("status");

const CONTENTS: readonly ListItem[] = TALLY_QUEST.tallies.map(
  ({ id, text }) => ({
    id,
    text,
    taskNumber: null,
    checkedOff: false,
    recurring: false,
    day: null,
    cadence: "daily",
    createdAt: new Date("2026-11-10T08:00:00Z"),
  }),
);

function card(text: string): ReturnType<typeof page.getByRole> {
  return page
    .getByRole("listitem")
    .filter({ has: page.getByText(text, { exact: true }) });
}

async function renderList(): Promise<void> {
  await render(
    <EditableScroll
      view="page"
      questId={TALLY_QUEST.quest.id}
      list={LIST}
      contents={CONTENTS}
      moveQuests={[]}
      tallies={TALLY_QUEST}
    />,
  );
}

describe("use_case_tally_lists", () => {
  test("each tally is a card with today's total, its last seven days and its total", {
    tags: ["discoverability"],
  }, async () => {
    await renderList();

    const words = card(WORDS);

    await expect
      .element(words.getByText(TALLIES_COPY.today, { exact: true }))
      .toBeVisible();
    await expect.element(words.getByText("250", { exact: true })).toBeVisible();
    await expect
      .element(words.getByText("4,738.5", { exact: true }))
      .toBeVisible();

    const days = words.getByRole(...named("list", TALLIES_COPY.recentDays));

    await expect.element(days).toBeVisible();
    expect(days.getByRole("listitem").elements()).toHaveLength(TALLY_DAYS);
    await expect
      .element(days.getByText(TALLIES_COPY.day("Mon", "23", "1,500.5")))
      .toBeInTheDocument();
    await expect
      .element(days.getByText(TALLIES_COPY.day("Sat", "21", "-12")))
      .toBeInTheDocument();
    await expect
      .element(card(BOOKS).getByText(`0${TALLIES_COPY.today}`, { exact: true }))
      .toBeVisible();
    // A tally has no check-off and can't be made recurring.
    await expect.element(page.getByRole("checkbox")).not.toBeInTheDocument();

    await words
      .getByRole(...named("button", LISTS_COPY.actions("tally")))
      .click();

    await expect
      .element(
        page.getByRole(
          ...named("menuitem", LISTS_COPY.removeListItem("tally")),
        ),
      )
      .toBeVisible();
  });

  test("opens a number field on Increment and shows the new total for today before the server replies", async () => {
    const increment = holdAction(vi.mocked(incrementTallyAction));
    await renderList();

    await card(WORDS)
      .getByRole(...named("button", TALLIES_COPY.increment))
      .click();
    const field = page.getByRole(
      ...named("spinbutton", TALLIES_COPY.incrementBy(WORDS)),
    );

    await expect.element(field).toHaveFocus();

    await field.fill("-2.75");
    await card(WORDS)
      .getByRole(...named("button", TALLIES_COPY.add))
      .click();

    await expect(increment.called).resolves.toStrictEqual([
      { questId: TALLY_QUEST.quest.id, id: WORDS_ID, amount: "-2.75" },
    ]);
    expect(incrementTallyAction).toHaveBeenCalledTimes(1);
    await expect.element(field).not.toBeInTheDocument();
    await expect
      .element(card(WORDS).getByText("247.25", { exact: true }))
      .toBeVisible();
    await expect.element(status).toHaveTextContent(TALLIES_COPY.saved);

    increment.answer({ kind: "saved" });

    await expect.element(status).toHaveTextContent(TALLIES_COPY.saved);
  });

  test("opens today's total on Edit today and restores it and reopens the field after a refusal", async () => {
    const edit = holdAction(vi.mocked(setTallyDayAction));
    await renderList();

    await card(WORDS)
      .getByRole(...named("button", TALLIES_COPY.editToday))
      .click();
    const field = page.getByRole(
      ...named("spinbutton", TALLIES_COPY.todayTotal(WORDS)),
    );

    await expect.element(field).toHaveDisplayValue("250");

    await field.fill("300.5");
    await page.getByRole(...named("button", TALLIES_COPY.save)).click();

    await expect(edit.called).resolves.toStrictEqual([
      {
        questId: TALLY_QUEST.quest.id,
        id: WORDS_ID,
        date: TALLY_QUEST.today,
        total: "300.5",
      },
    ]);
    expect(setTallyDayAction).toHaveBeenCalledTimes(1);
    await expect.element(field).not.toBeInTheDocument();
    await expect
      .element(card(WORDS).getByText("300.5", { exact: true }))
      .toBeVisible();

    edit.answer({ kind: "problem", text: LISTS_COPY.saveFailed });

    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(LISTS_COPY.saveFailed);
    await expect.element(field).toHaveDisplayValue("300.5");
    await expect
      .element(card(WORDS).getByText("250", { exact: true }))
      .toBeVisible();
    await expect.element(status).toHaveTextContent("");
  });

  test("editing today's total clears a refusal from Increment", {
    tags: ["feedback-recovery"],
  }, async () => {
    vi.mocked(incrementTallyAction).mockResolvedValueOnce({
      kind: "problem",
      text: LISTS_COPY.saveFailed,
    });
    const edit = holdAction(vi.mocked(setTallyDayAction));
    await renderList();
    const words = card(WORDS);
    await words.getByRole(...named("button", TALLIES_COPY.increment)).click();
    await words.getByRole("spinbutton").fill("2");
    await words.getByRole(...named("button", TALLIES_COPY.add)).click();

    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(LISTS_COPY.saveFailed);

    await words.getByRole(...named("button", TALLIES_COPY.cancel)).click();
    await words.getByRole(...named("button", TALLIES_COPY.editToday)).click();
    await words.getByRole("spinbutton").fill("300");
    await words.getByRole(...named("button", TALLIES_COPY.save)).click();
    await edit.called;

    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();

    edit.answer({ kind: "saved" });

    await expect.element(status).toHaveTextContent(TALLIES_COPY.saved);
  });

  test("a number a tally can't hold is refused with the reason, and Cancel closes the field", {
    tags: ["feedback-recovery"],
  }, async () => {
    await renderList();

    await card(WORDS)
      .getByRole(...named("button", TALLIES_COPY.increment))
      .click();
    const field = page.getByRole(
      ...named("spinbutton", TALLIES_COPY.incrementBy(WORDS)),
    );
    await field.fill("1.1234567");
    await card(WORDS)
      .getByRole(...named("button", TALLIES_COPY.add))
      .click();

    await expect
      .element(page.getByText(TALLIES_COPY.problems["invalid-amount"]))
      .toBeVisible();
    await expect.element(field).toHaveDisplayValue("1.1234567");
    expect(incrementTallyAction).not.toHaveBeenCalled();

    await page.getByRole(...named("button", TALLIES_COPY.cancel)).click();

    await expect.element(field).not.toBeInTheDocument();
  });
});
