// "use_case_prophecies_passages" in use-cases/passages.md, in the browser: a Dates
// list's page shows its dates in day order, each with its leaf and when it
// is, its past ones under a closed Past fold; and its Add a date dialog
// chooses a new date's day with the keyboard or a pointer. Today is the
// issue's Background's, Monday 30 November 2026. What each change saves is
// the server tests'.

import { GRIMOIRE_ID, TODAY, editablePassageFixture } from "../../../stories/fixtures/components/date-passage-page.fixture.tsx";
import type { JSX } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { changeSpellAction } from "@/actions/passages/spell-actions.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { SPELL_ID } from "@/shared/domain/passages/spell.ts";
import { DATES_COPY } from "@/shared/presentation/copy/dates.ts";
import { PASSAGE_PAGE_COPY } from "@/shared/presentation/copy/passage-page.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { dayWords } from "@/shared/presentation/dates/date-words.ts";
import { savedWithHistory } from "../passages/saved-passage-change.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import { matching } from "../../support/matchers.mts";
import { dateMark } from "../../support/parts/date-list/browser.ts";
import {
  NARROWEST_VIEWPORT,
  PHONE_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";



const DEADLINES: Passage = {
  id: PASSAGE_ID.parse(crypto.randomUUID()),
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
// The least font weight that reads as bold.
const BOLD = 600;
const PAST_AFTER_ADD = 3;

function date(text: string, day: string): Spell {
  return {
    id: SPELL_ID.parse(crypto.randomUUID()),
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
const COMMITTEE_MEETING = date("Committee meeting", "2026-11-18");
const DATES: readonly Spell[] = [
  COMMITTEE_MEETING,
  date("Chapter 2 draft due", "2026-11-25"),
  date("Advisor check-in", TODAY),
  date("Conference abstract due", "2026-12-03"),
  date("Grant deadline", "2027-01-15"),
  date("Thesis defense", "2027-03-02"),
];

function deadlines(
  contents: readonly Spell[] = DATES,
  list: Passage = DEADLINES,
): JSX.Element {
  return (
    editablePassageFixture({ list, contents })
  );
}

const searchBox = page.getByRole(
  ...named(
    "searchbox",
    PASSAGE_PAGE_COPY.searchIn(DEADLINES.type, DEADLINES.name),
  ),
);
const addButton = page.getByRole(...named("button", PASSAGE_PAGE_COPY.add));
const dialog = page.getByRole(
  ...named("dialog", DATES_COPY.dialog.addTitle(DEADLINES.name)),
);

function row(text: string): ReturnType<typeof page.getByRole> {
  return page.getByRole("listitem").filter({ hasText: text });
}

function dayButton(day: string): ReturnType<typeof page.getByRole> {
  return dialog.getByRole(...named("button", dayWords(day, TODAY).name));
}

function pastFold(count: number): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("group", DATES_COPY.pastCount(count)));
}

// How far the page has scrolled, and how wide its content is.
function pageShape(): { readonly top: number; readonly width: number } {
  return {
    top: document.documentElement.scrollTop,
    width: document.documentElement.scrollWidth,
  };
}

describe("date list page", () => {
  beforeEach(async () => {
    applyTheme();
    await setViewport(PHONE_VIEWPORT);
  });

  afterEach(() => {
    vi.mocked(changeSpellAction).mockReset();
  });

  describe("use_case_prophecies_passages: the list", () => {
    test("dates show in day order with no reorder handles, the past ones under a closed Past fold, oldest first", async () => {
      await render(deadlines());
      const fold = pastFold(2);

      await expect.element(fold).toBeVisible();
      await expect.element(fold).not.toHaveAttribute("open");

      const coming = page
        .getByRole(...named("list", DEADLINES.name))
        .getByRole("listitem");

      await expect
        .poll(() => coming.elements().map((each) => each.textContent))
        .toStrictEqual(
          COMING_TEXTS.map((text) => matching.stringContaining(text)),
        );
      expect(
        page.getByRole(...named("button", REORDER_HANDLE)).elements(),
      ).toStrictEqual([]);

      await fold.getByText(DATES_COPY.pastCount(2), { exact: true }).click();

      await expect.element(fold).toHaveAttribute("open");

      const past = page
        .getByRole(...named("list", DATES_COPY.past))
        .getByRole("listitem");

      await expect
        .poll(() => past.elements().map((each) => each.textContent))
        .toStrictEqual([
          matching.stringContaining("Committee meeting"),
          matching.stringContaining("Chapter 2 draft due"),
        ]);
      await expect.element(row("Committee meeting")).toBeVisible();
    });

    test("each date has its leaf and its when-line, and today's date is highlighted and bold", {
      tags: ["visual-pointer"],
    }, async () => {
      await render(deadlines());

      await expect.element(row("Conference abstract due")).toBeVisible();

      const leaf = row("Conference abstract due").getByRole(
        ...named(
          "button",
          DATES_COPY.changeDay(
            "Conference abstract due",
            dayWords("2026-12-03", TODAY),
          ),
        ),
      );

      await expect.element(leaf).toHaveTextContent("Dec 3");
      await expect
        .element(row("Conference abstract due"))
        .toMatchTextContent("Thursday · in 3 days");
      await expect
        .element(row("Grant deadline"))
        .toMatchTextContent("2027 · in 7 weeks");
      await expect
        .element(row("Advisor check-in"))
        .toMatchTextContent(DATES_COPY.countdown({ kind: "today" }));

      const today = row("Advisor check-in");

      expect(dateMark(today)).toHaveAttribute("data-today", "true");

      const text = today
        .getByText("Advisor check-in", { exact: true })
        .element();

      expect(Number(getComputedStyle(text).fontWeight)).toBeGreaterThanOrEqual(
        BOLD,
      );
      // Its leaf opens Change date.
      await expect
        .element(
          page.getByRole(
            ...named(
              "button",
              DATES_COPY.changeDay("Advisor check-in", dayWords(TODAY, TODAY)),
            ),
          ),
        )
        .toBeVisible();
    });

    test("search filters the Past fold too", async () => {
      await render(deadlines());
      await searchBox.fill("draft");

      await expect
        .element(page.getByText(DATES_COPY.pastCount(1)))
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("list", DEADLINES.name)))
        .not.toBeInTheDocument();

      await searchBox.fill("deadline");

      await expect
        .element(page.getByText(DATES_COPY.pastCount(1)))
        .not.toBeInTheDocument();
      await expect.element(row("Grant deadline")).toBeVisible();
    });

    test("changing a Dates scroll to plain clears its date search", async () => {
      const view = await render(deadlines());
      await searchBox.fill("deadline");
      await view.rerender(
        deadlines(
          DATES.map((item) => ({ ...item, day: null })),
          { ...DEADLINES, type: "plain" },
        ),
      );

      await expect.element(page.getByRole("searchbox")).toHaveValue("");
      await expect.element(row("Advisor check-in")).toBeVisible();
    });
  });

  describe("use_case_prophecies_passages: the Add a date dialog", () => {
    test("opens the dialog on Add with the box's text and today focused, then chooses a day by keyboard", {
      tags: ["keyboard-focus"],
    }, async () => {
      await render(deadlines());
      const before = pageShape();
      await searchBox.fill("Abstract due");
      await userEvent.keyboard("{Enter}");

      await expect.element(dialog).toBeVisible();
      await expect
        .element(dialog.getByRole(...named("textbox", DATES_COPY.dialog.text)))
        .toHaveValue("Abstract due");
      await expect.element(dayButton(TODAY)).toHaveFocus();
      await expect
        .element(dayButton(TODAY))
        .toHaveAttribute("aria-current", "date");
      await expect
        .element(dayButton(TODAY))
        .toHaveAttribute("aria-pressed", "true");
      expect(pageShape()).toStrictEqual(before);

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
        .element(dialog.getByRole(...named("heading", "January 2027")))
        .toBeVisible();

      await userEvent.keyboard("{PageUp}");

      await expect.element(dayButton("2026-12-03")).toHaveFocus();

      const add = holdAction(vi.mocked(changeSpellAction));
      await dialog.getByRole(...named("button", DATES_COPY.dialog.add)).click();
      const [request] = await add.called;

      expect(request).toStrictEqual({
        questId: GRIMOIRE_ID,
        listId: DEADLINES.id,
        change: { kind: "add", text: "Abstract due", day: "2026-12-03" },
      });

      add.answer(
        savedWithHistory(GRIMOIRE_ID, DEADLINES.id, DEADLINES.version + 1),
      );

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(searchBox).toHaveValue("");
      await expect.element(searchBox).toHaveFocus();
      await expect
        .element(
          page.getByRole("status").filter({
            hasText: DATES_COPY.added("Abstract due", "Thursday 3 December"),
          }),
        )
        .toBeInTheDocument();
      await expect
        .element(page.getByRole(...named("button", PASSAGES_COPY.undo)))
        .toBeVisible();
      expect(pageShape()).toStrictEqual(before);
    });

    test("a date saved in the past opens the Past fold and is highlighted there", async () => {
      const screen = await render(deadlines());
      await searchBox.fill("Lab meeting");
      await addButton.click();
      await dayButton("2026-11-20").click();
      vi.mocked(changeSpellAction).mockResolvedValueOnce(
        savedWithHistory(GRIMOIRE_ID, DEADLINES.id, DEADLINES.version + 1),
      );
      await dialog.getByRole(...named("button", DATES_COPY.dialog.add)).click();

      await expect.element(dialog).not.toBeInTheDocument();

      await screen.rerender(
        deadlines([
          COMMITTEE_MEETING,
          date("Lab meeting", "2026-11-20"),
          ...DATES.slice(1),
        ]),
      );

      await expect.element(pastFold(PAST_AFTER_ADD)).toHaveAttribute("open");
      await expect.element(row("Lab meeting")).toBeVisible();
      expect(dateMark(row("Lab meeting"))).toHaveAttribute(
        "data-fresh",
        "true",
      );
    });

    test("the same text on the same day is refused, and the dialog stays open with the reason", {
      tags: ["feedback-recovery"],
    }, async () => {
      await render(deadlines());
      await searchBox.fill("Grant deadline");
      await addButton.click();
      await dialog
        .getByRole(...named("button", DATES_COPY.dialog.nextMonth))
        .click();
      await dialog
        .getByRole(...named("button", DATES_COPY.dialog.nextMonth))
        .click();
      await dayButton("2027-01-15").click();
      await dialog.getByRole(...named("button", DATES_COPY.dialog.add)).click();

      await expect.element(dialog.getByRole("alert")).toBeVisible();
      await expect.element(dialog).toBeVisible();
      expect(changeSpellAction).not.toHaveBeenCalled();
    });

    test.each([
      ["Escape", (): Promise<void> => userEvent.keyboard("{Escape}")],
      [
        "Cancel",
        (): Promise<void> =>
          dialog
            .getByRole(...named("button", DATES_COPY.dialog.cancel))
            .click(),
      ],
      [
        "the close button",
        (): Promise<void> =>
          dialog.getByRole(...named("button", DATES_COPY.dialog.close)).click(),
      ],
    ] as const)(
      "%s adds nothing and keeps the box's text",
      async (_, close) => {
        expect.hasAssertions();

        await render(deadlines());
        await searchBox.fill("Abstract due");
        await addButton.click();

        await expect.element(dialog).toBeVisible();

        await close();

        await expect.element(dialog).not.toBeInTheDocument();
        await expect.element(searchBox).toHaveValue("Abstract due");
        await expect.element(searchBox).toHaveFocus();
        expect(changeSpellAction).not.toHaveBeenCalled();
      },
    );

    test("a date's leaf opens Change date, whose Save saves its text and day", async () => {
      await render(deadlines());
      await page
        .getByRole(
          ...named(
            "button",
            DATES_COPY.changeDay(
              "Conference abstract due",
              dayWords("2026-12-03", TODAY),
            ),
          ),
        )
        .click();
      const change = page.getByRole(
        ...named("dialog", DATES_COPY.dialog.changeTitle),
      );

      await expect.element(change).toBeVisible();
      await expect
        .element(
          change.getByRole(
            ...named("button", dayWords("2026-12-03", TODAY).name),
          ),
        )
        .toHaveFocus();

      await userEvent.keyboard("{ArrowRight}");
      await userEvent.keyboard("{Enter}");
      vi.mocked(changeSpellAction).mockResolvedValueOnce(
        savedWithHistory(GRIMOIRE_ID, DEADLINES.id, DEADLINES.version + 1),
      );
      await change
        .getByRole(...named("button", DATES_COPY.dialog.save))
        .click();

      await expect.element(change).not.toBeInTheDocument();
      expect(changeSpellAction).toHaveBeenCalledWith({
        questId: GRIMOIRE_ID,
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
});
