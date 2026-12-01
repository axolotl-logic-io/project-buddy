// "use_case_date_lists" in use-cases/lists.md, in the browser: a Dates
// list's page shows its dates in day order, each with its leaf and when it
// is, its past ones under a closed Past fold; and its Add a date dialog
// chooses a new date's day with the keyboard or a pointer. Today is the
// issue's Background's, Monday 30 November 2026. What each change saves is
// the server tests'.

import type { JSX } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { dayWords } from "@/components/date-words.ts";
import { ListPage } from "@/components/list-page.tsx";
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
import {
  NARROWEST_VIEWPORT,
  PHONE_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";

const QUEST_ID = questIdFixture();
const TODAY = "2026-11-30";
const DEADLINES: List = {
  id: LIST_ID.parse(crypto.randomUUID()),
  position: 1,
  name: "Deadlines",
  type: "date",
  version: 4,
};
const REORDER_HANDLE = /^Reorder/u;
// The Background's dates of today or later, in day order.
const COMING_TEXTS = [
  "Advisor check-in",
  "Conference abstract due",
  "Grant deadline",
  "Thesis defense",
];
const COMING: number = COMING_TEXTS.length;
// The least font weight that reads as bold.
const BOLD = 600;

function date(text: string, day: string): ListItem {
  return {
    id: LIST_ITEM_ID.parse(crypto.randomUUID()),
    text,
    taskNumber: null,
    checkedOff: false,
    recurring: false,
    day,
    cadence: "daily",
    createdAt: new Date("2026-11-10T08:00:00Z"),
  };
}

// The Background's dates, in day order, as the store gives them.
const DATES = [
  date("Committee meeting", "2026-11-18"),
  date("Chapter 2 draft due", "2026-11-25"),
  date("Advisor check-in", TODAY),
  date("Conference abstract due", "2026-12-03"),
  date("Grant deadline", "2027-01-15"),
  date("Thesis defense", "2027-03-02"),
];

function deadlines(contents: readonly ListItem[] = DATES): JSX.Element {
  return (
    <ListPage
      questId={QUEST_ID}
      quest="Thesis"
      back={`/quests/${QUEST_ID}`}
      list={DEADLINES}
      contents={contents}
      destinations={[]}
      history={undefined}
      tallies={undefined}
      next={undefined}
      rites={undefined}
      today={TODAY}
    />
  );
}

const searchBox = page.getByRole("searchbox", {
  name: LIST_PAGE_COPY.searchIn("date", DEADLINES.name),
});
const addButton = page.getByRole("button", {
  name: LIST_PAGE_COPY.add,
  exact: true,
});
const dialog = page.getByRole("dialog", {
  name: DATES_COPY.dialog.addTitle(DEADLINES.name),
});

function row(text: string): ReturnType<typeof page.getByRole> {
  return page.getByRole("listitem").filter({ hasText: text });
}

function dayButton(day: string): ReturnType<typeof page.getByRole> {
  return dialog.getByRole("button", { name: dayWords(day, TODAY).name });
}

function pastFold(): HTMLDetailsElement {
  const fold = document.querySelector("details.date-past");
  if (!(fold instanceof HTMLDetailsElement)) {
    throw new Error("The Past fold is missing");
  }
  return fold;
}

// How far the page has scrolled, and how wide its content is.
function pageShape(): { readonly top: number; readonly width: number } {
  return {
    top: document.documentElement.scrollTop,
    width: document.documentElement.scrollWidth,
  };
}

beforeEach(async () => {
  applyTheme("parchment");
  await setViewport(PHONE_VIEWPORT);
});

afterEach(() => {
  vi.mocked(changeListItemAction).mockReset();
});

describe("use_case_date_lists: the list", () => {
  test("dates show in day order with no reorder handles, the past ones under a closed Past fold, oldest first", {
    tags: ["product-outcome"],
  }, async () => {
    await render(deadlines());
    const fold = page.getByText(DATES_COPY.pastCount(2));
    await expect.element(fold).toBeVisible();
    expect(pastFold().open).toBe(false);
    const coming = page
      .getByRole("list", { name: DEADLINES.name })
      .getByRole("listitem")
      .elements()
      .map((each) => each.textContent ?? "");
    expect(coming).toHaveLength(COMING);
    expect(
      coming.map((text) => COMING_TEXTS.find((each) => text.includes(each))),
    ).toEqual(COMING_TEXTS);
    expect(
      page.getByRole("button", { name: REORDER_HANDLE }).elements(),
    ).toEqual([]);

    await fold.click();
    expect(pastFold().open).toBe(true);
    const past = page
      .getByRole("list", { name: DATES_COPY.past })
      .getByRole("listitem")
      .elements()
      .map((each) => each.textContent ?? "");
    expect(past[0]).toContain("Committee meeting");
    expect(past[1]).toContain("Chapter 2 draft due");
    await expect.element(row("Committee meeting")).toBeVisible();
  });

  test("each date has its leaf and its when-line, and today's date is highlighted and bold", {
    tags: ["visual-pointer"],
  }, async () => {
    await render(deadlines());
    await expect.element(row("Conference abstract due")).toBeVisible();
    const leaf = row("Conference abstract due")
      .element()
      .querySelector(".date-leaf");
    expect([
      leaf?.querySelector(".date-leaf-month")?.textContent,
      leaf?.querySelector(".date-leaf-day")?.textContent,
    ]).toEqual(["Dec", "3"]);
    await expect
      .element(row("Conference abstract due"))
      .toMatchTextContent("Thursday · in 3 days");
    await expect
      .element(row("Grant deadline"))
      .toMatchTextContent("2027 · in 7 weeks");
    await expect.element(row("Advisor check-in")).toMatchTextContent("Today");
    const today = row("Advisor check-in").element();
    const mark = today.querySelector(".date-mark");
    expect(mark?.getAttribute("data-today")).toBe("true");
    const text = today.querySelector(".editable-text");
    if (text === null) {
      throw new Error("The date's text is missing");
    }
    expect(Number(getComputedStyle(text).fontWeight)).toBeGreaterThanOrEqual(
      BOLD,
    );
    // Its leaf opens Change date.
    await expect
      .element(
        page.getByRole("button", {
          name: DATES_COPY.changeDay(
            "Advisor check-in",
            dayWords(TODAY, TODAY).name,
          ),
        }),
      )
      .toBeVisible();
  });

  test("search filters the Past fold too", {
    tags: ["product-outcome"],
  }, async () => {
    await render(deadlines());
    await searchBox.fill("draft");
    await expect.element(page.getByText(DATES_COPY.pastCount(1))).toBeVisible();
    await expect
      .element(page.getByRole("list", { name: DEADLINES.name }))
      .not.toBeInTheDocument();
    await searchBox.fill("deadline");
    await expect
      .element(page.getByText(DATES_COPY.pastCount(1)))
      .not.toBeInTheDocument();
    await expect.element(row("Grant deadline")).toBeVisible();
  });
});

describe("use_case_date_lists: the Add a date dialog", () => {
  test("Add opens it on the box's text, with today chosen and in focus, and the keyboard chooses a day", {
    tags: ["keyboard-focus"],
  }, async () => {
    await render(deadlines());
    const before = pageShape();
    await searchBox.fill("Abstract due");
    await userEvent.keyboard("{Enter}");
    await expect.element(dialog).toBeVisible();
    await expect
      .element(dialog.getByRole("textbox", { name: DATES_COPY.dialog.text }))
      .toHaveValue("Abstract due");
    await expect.element(dayButton(TODAY)).toHaveFocus();
    await expect
      .element(dayButton(TODAY))
      .toHaveAttribute("aria-current", "date");
    await expect
      .element(dayButton(TODAY))
      .toHaveAttribute("aria-pressed", "true");
    expect(pageShape()).toEqual(before);

    // Arrows move a day or a week; Enter chooses.
    await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    await expect.element(dayButton("2026-12-03")).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    await expect.element(dayButton("2026-12-10")).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}");
    await userEvent.keyboard("{Enter}");
    await expect
      .element(dayButton("2026-12-03"))
      .toHaveAttribute("aria-pressed", "true");
    await expect
      .element(dialog.getByText("Thursday 3 December 2026"))
      .toBeVisible();
    // Page Down and Page Up move a month.
    await userEvent.keyboard("{PageDown}");
    await expect.element(dayButton("2027-01-03")).toHaveFocus();
    await expect
      .element(dialog.getByRole("heading", { name: "January 2027" }))
      .toBeVisible();
    await userEvent.keyboard("{PageUp}");
    await expect.element(dayButton("2026-12-03")).toHaveFocus();

    const add = holdAction(vi.mocked(changeListItemAction));
    await dialog.getByRole("button", { name: DATES_COPY.dialog.add }).click();
    const [request] = await add.called;
    expect(request).toEqual({
      questId: QUEST_ID,
      listId: DEADLINES.id,
      change: { kind: "add", text: "Abstract due", day: "2026-12-03" },
    });
    add.answer({ kind: "saved", undoVersion: DEADLINES.version + 1 });
    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(searchBox).toHaveValue("");
    await expect.element(searchBox).toHaveFocus();
    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent(
        DATES_COPY.added("Abstract due", "Thursday 3 December"),
      );
    await expect
      .element(page.getByRole("button", { name: LISTS_COPY.undo }))
      .toBeVisible();
    expect(pageShape()).toEqual(before);
  });

  test("a date saved in the past opens the Past fold and is highlighted there", {
    tags: ["product-outcome"],
  }, async () => {
    const screen = await render(deadlines());
    await searchBox.fill("Lab meeting");
    await addButton.click();
    await dayButton("2026-11-20").click();
    vi.mocked(changeListItemAction).mockResolvedValueOnce({
      kind: "saved",
      undoVersion: DEADLINES.version + 1,
    });
    await dialog.getByRole("button", { name: DATES_COPY.dialog.add }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    await screen.rerender(
      deadlines([
        DATES[0] ?? date("", TODAY),
        date("Lab meeting", "2026-11-20"),
        ...DATES.slice(1),
      ]),
    );
    expect(pastFold().open).toBe(true);
    await expect.element(row("Lab meeting")).toBeVisible();
    expect(
      row("Lab meeting")
        .element()
        .querySelector(".date-mark")
        ?.getAttribute("data-fresh"),
    ).toBe("true");
  });

  test("the same text on the same day is refused, and the dialog stays open with the reason", {
    tags: ["feedback-recovery"],
  }, async () => {
    await render(deadlines());
    await searchBox.fill("Grant deadline");
    await addButton.click();
    await dialog
      .getByRole("button", { name: DATES_COPY.dialog.nextMonth })
      .click();
    await dialog
      .getByRole("button", { name: DATES_COPY.dialog.nextMonth })
      .click();
    await dayButton("2027-01-15").click();
    await dialog.getByRole("button", { name: DATES_COPY.dialog.add }).click();
    await expect.element(dialog.getByRole("alert")).toBeVisible();
    await expect.element(dialog).toBeVisible();
    expect(changeListItemAction).not.toHaveBeenCalled();
  });

  test.each([
    ["Escape", (): Promise<void> => userEvent.keyboard("{Escape}")],
    [
      "Cancel",
      (): Promise<void> =>
        dialog.getByRole("button", { name: DATES_COPY.dialog.cancel }).click(),
    ],
    [
      "the close button",
      (): Promise<void> =>
        dialog.getByRole("button", { name: DATES_COPY.dialog.close }).click(),
    ],
  ] as const)("%s adds nothing and keeps the box's text", async (_, close) => {
    await render(deadlines());
    await searchBox.fill("Abstract due");
    await addButton.click();
    await expect.element(dialog).toBeVisible();
    await close();
    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(searchBox).toHaveValue("Abstract due");
    await expect.element(searchBox).toHaveFocus();
    expect(changeListItemAction).not.toHaveBeenCalled();
  });

  test("a date's leaf opens Change date, whose Save saves its text and day", {
    tags: ["product-outcome"],
  }, async () => {
    await render(deadlines());
    await page
      .getByRole("button", {
        name: DATES_COPY.changeDay(
          "Conference abstract due",
          dayWords("2026-12-03", TODAY).name,
        ),
      })
      .click();
    const change = page.getByRole("dialog", {
      name: DATES_COPY.dialog.changeTitle,
    });
    await expect.element(change).toBeVisible();
    await expect
      .element(
        change.getByRole("button", {
          name: dayWords("2026-12-03", TODAY).name,
        }),
      )
      .toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard("{Enter}");
    vi.mocked(changeListItemAction).mockResolvedValueOnce({
      kind: "saved",
      undoVersion: DEADLINES.version + 1,
    });
    await change.getByRole("button", { name: DATES_COPY.dialog.save }).click();
    await expect.element(change).not.toBeInTheDocument();
    expect(changeListItemAction).toHaveBeenCalledWith({
      questId: QUEST_ID,
      listId: DEADLINES.id,
      change: {
        kind: "date",
        id: DATES[3]?.id,
        text: "Conference abstract due",
        day: "2026-12-04",
      },
    });
  });

  test("at 320 px the page and the dialog fit with nothing to scroll sideways", {
    tags: ["visual-pointer"],
  }, async () => {
    await setViewport(NARROWEST_VIEWPORT);
    await render(deadlines());
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      NARROWEST_VIEWPORT.width,
    );
    await searchBox.fill("Abstract due");
    await addButton.click();
    await expect.element(dialog).toBeVisible();
    const panel = dialog.element();
    expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      NARROWEST_VIEWPORT.width,
    );
  });
});
