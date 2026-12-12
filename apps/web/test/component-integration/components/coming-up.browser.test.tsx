// "use_case_home_dates" in use-cases/home.md, in the browser: Home's Coming
// up shows the dates it is given in their order, each with its leaf, its
// text, how far off it is and its quest's name, which links to the quest,
// with today's dates washed and bold; or, with none, how to make a Dates
// list. Which dates come up, and in what order, is the server tests'. Today
// is the issue's Background's, Monday 30 November 2026.
// "use_case_home_add_date": the add row's dialog, closed unsaved, refusing
// a date the list has, and refused by the server. Adding one is the
// acceptance tests'.

import { beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { ComingUp } from "@/components/coming-up.tsx";
import { dayWords } from "@/components/date-words.ts";
import type { ComingDate, DateLists } from "@/lists/date-store.ts";
import { LIST_ID } from "@/lists/list.ts";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import { matching } from "../../support/matchers.mts";
import {
  NARROWEST_VIEWPORT,
  PHONE_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";

const TODAY = "2026-11-30";
const THESIS = {
  id: questIdFixture("5d2a8c4e-1b7f-4e3a-9c6d-8f0b2e4a6c1d"),
  name: "Thesis",
};
const LIFE = {
  id: questIdFixture("7e4c1a9b-3d5f-4b8e-a2c6-0d9f1b3e5a7c"),
  name: "Life",
};
const DEADLINES = LIST_ID.parse("2f6b9d1e-4c8a-4e7b-b3d5-1a9c7e2f4b6d");
// The least font weight that reads as bold.
const BOLD = 600;
// A quest name with no space to break at, longer than a phone is wide.
const LONG_NAME_REPEATS = 12;

function coming(
  text: string,
  day: string,
  quest: ComingDate["quest"] = THESIS,
): ComingDate {
  return {
    id: LIST_ITEM_ID.parse(crypto.randomUUID()),
    listId: DEADLINES,
    text,
    day,
    today: TODAY,
    quest,
  };
}

const ADVISOR = coming("Advisor check-in", TODAY);
const ABSTRACT = coming("Conference abstract due", "2026-12-03");
const BIRTHDAY = coming("Mom's birthday", "2026-12-12", LIFE);
const GRANT = coming("Grant deadline", "2027-01-15");
const DATES: readonly ComingDate[] = [ADVISOR, ABSTRACT, BIRTHDAY, GRANT];

const NO_LISTS: DateLists = { choices: [], defaultList: undefined };
const DATE_LISTS: DateLists = {
  choices: [
    {
      questId: THESIS.id,
      questName: THESIS.name,
      id: DEADLINES,
      name: "Deadlines",
      today: TODAY,
    },
  ],
  defaultList: DEADLINES,
};

const timeline = page.getByRole(...named("list", DATES_COPY.home.heading));

function row({
  text,
  day,
  today,
  quest,
}: ComingDate): ReturnType<typeof page.getByRole> {
  return timeline.getByRole(
    ...named(
      "listitem",
      DATES_COPY.home.row(text, dayWords(day, today).name, quest.name),
    ),
  );
}

describe("Coming up", () => {
  beforeEach(async () => {
    applyTheme("parchment");
    await setViewport(PHONE_VIEWPORT);
  });

  describe("use_case_home_dates", () => {
    test("shows dates in day order on Coming up, with a leaf, countdown and quest link for each date", async () => {
      await render(<ComingUp dates={DATES} lists={NO_LISTS} />);

      await expect
        .element(page.getByRole(...named("heading", DATES_COPY.home.heading)))
        .toBeVisible();
      await expect
        .poll(() =>
          timeline
            .getByRole("listitem")
            .elements()
            .map((each) => each.textContent),
        )
        .toStrictEqual(
          DATES.map(({ text }) => matching.stringContaining(text)),
        );

      await expect
        .element(row(ABSTRACT))
        .toMatchTextContent("in 3 days · Thesis");
      await expect
        .element(row(BIRTHDAY))
        .toMatchTextContent("in 12 days · Life");
      await expect
        .element(row(GRANT))
        .toMatchTextContent("in 7 weeks · Thesis");

      const leaf = row(ABSTRACT).getByRole(
        ...named("img", "Thursday 3 December 2026"),
      );

      await expect.element(leaf).toHaveTextContent("Dec3");
      await expect
        .element(row(BIRTHDAY).getByRole(...named("link", LIFE.name)))
        .toHaveAttribute("href", `/quests/${LIFE.id}`);
      await expect
        .element(row(GRANT).getByRole(...named("link", THESIS.name)))
        .toHaveAttribute("href", `/quests/${THESIS.id}`);
    });

    test("screen readers hear each date's full day before how far off it is", {
      tags: ["discoverability"],
    }, async () => {
      await render(<ComingUp dates={DATES} lists={NO_LISTS} />);
      const name = "Thursday 3 December 2026";

      await expect
        .element(row(ABSTRACT))
        .toHaveAccessibleName(
          DATES_COPY.home.row(ABSTRACT.text, name, THESIS.name),
        );

      const leaf = row(ABSTRACT).getByRole(...named("img", name));
      const countdown = row(ABSTRACT).getByText("in 3 days ·", { exact: true });

      await expect.element(leaf).toBeVisible();
      await expect.element(countdown).toBeVisible();
      expect(leaf.element().compareDocumentPosition(countdown.element())).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });

    test("a date on today is washed and its text bold; later dates aren't", {
      tags: ["visual-pointer"],
    }, async () => {
      await render(<ComingUp dates={DATES} lists={NO_LISTS} />);

      await expect
        .element(row(ADVISOR))
        .toMatchTextContent(DATES_COPY.countdown({ kind: "today" }));

      const today = row(ADVISOR).element();
      const later = row(ABSTRACT).element();

      expect(today).toHaveAttribute("data-today", "true");
      expect(later).toHaveAttribute("data-today", "false");
      expect(getComputedStyle(today).backgroundColor).not.toBe(
        getComputedStyle(later).backgroundColor,
      );

      function weight(date: ComingDate): number {
        const text = row(date).getByText(date.text, { exact: true }).element();
        return Number(getComputedStyle(text).fontWeight);
      }

      expect(weight(ADVISOR)).toBeGreaterThanOrEqual(BOLD);
      expect(weight(ABSTRACT)).toBeLessThan(BOLD);
    });

    test("with nothing coming up, it says how to make a Dates list", {
      tags: ["discoverability"],
    }, async () => {
      await render(<ComingUp dates={[]} lists={NO_LISTS} />);

      await expect.element(page.getByText(DATES_COPY.home.empty)).toBeVisible();
      await expect.element(timeline).not.toBeInTheDocument();
    });

    test("at 320 px a long text and quest name wrap, with nothing to scroll sideways", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(NARROWEST_VIEWPORT);
      const long = "Unbroken".repeat(LONG_NAME_REPEATS);
      const longDate = coming(long, "2027-03-02", {
        id: THESIS.id,
        name: long,
      });
      await render(
        <ComingUp dates={[...DATES, longDate]} lists={DATE_LISTS} />,
      );

      await expect.element(row(longDate)).toBeVisible();
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        NARROWEST_VIEWPORT.width,
      );
    });
  });

  describe("use_case_home_add_date", () => {
    const addDate = page.getByRole(...named("button", DATES_COPY.home.addDate));
    const field = page.getByRole(...named("textbox", DATES_COPY.home.field));
    const dialog = page.getByRole(
      ...named("dialog", DATES_COPY.dialog.addTitle("Thesis › Deadlines")),
    );

    async function openDialog(text: string): Promise<void> {
      await addDate.click();
      await field.fill(text);
      await page.getByRole(...named("button", HOME_COPY.add)).click();
    }

    test("without a Dates list there is no add button", {
      tags: ["discoverability"],
    }, async () => {
      await render(<ComingUp dates={DATES} lists={NO_LISTS} />);

      await expect.element(timeline).toBeVisible();
      await expect.element(addDate).not.toBeInTheDocument();
    });

    test("closing the dialog without adding keeps the text and returns focus to the field", {
      tags: ["keyboard-focus"],
    }, async () => {
      await render(<ComingUp dates={DATES} lists={DATE_LISTS} />);
      await openDialog("Defence rehearsal");

      await expect.element(dialog).toBeVisible();

      await dialog
        .getByRole(...named("button", DATES_COPY.dialog.cancel))
        .click();

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(field).toHaveValue("Defence rehearsal");
      await expect.element(field).toHaveFocus();

      await userEvent.keyboard("{Enter}");

      await expect.element(dialog).toBeVisible();

      await userEvent.keyboard("{Escape}");

      await expect.element(field).toHaveValue("Defence rehearsal");
      await expect.element(field).toHaveFocus();

      await userEvent.keyboard("{Escape}");

      await expect.element(addDate).toHaveFocus();
      expect(changeListItemAction).not.toHaveBeenCalled();
    });

    test("a date the list already has on that day is refused in the dialog", {
      tags: ["feedback-recovery"],
    }, async () => {
      await render(<ComingUp dates={DATES} lists={DATE_LISTS} />);
      await openDialog(ADVISOR.text.toUpperCase());

      await dialog.getByRole(...named("button", DATES_COPY.dialog.add)).click();

      await expect
        .element(dialog.getByRole("alert"))
        .toHaveTextContent(
          DATES_COPY.dialog.already(
            ADVISOR.text,
            dayWords(TODAY, TODAY).inStatus,
          ),
        );
      expect(changeListItemAction).not.toHaveBeenCalled();
    });

    test("a refused add stays in the dialog with the problem", {
      tags: ["feedback-recovery"],
    }, async () => {
      vi.mocked(changeListItemAction).mockResolvedValue({
        kind: "problem",
        text: LISTS_COPY.changeProblems.missing,
      });
      await render(<ComingUp dates={DATES} lists={DATE_LISTS} />);
      await openDialog("Defence rehearsal");

      await dialog.getByRole(...named("button", DATES_COPY.dialog.add)).click();

      await expect
        .element(dialog.getByRole("alert"))
        .toHaveTextContent(LISTS_COPY.changeProblems.missing);
      await expect.element(dialog).toBeVisible();
    });
  });
});
