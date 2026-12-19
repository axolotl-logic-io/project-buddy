// "use_case_home_prophecies" in use-cases/home.md, in the browser: Home's Coming
// up shows the dates it is given in their order, each with its leaf, its
// text, how far off it is and its quest's name, which links to the quest,
// with today's dates washed and bold; or, with none, how to make a Dates
// list. Which dates come up, and in what order, is the server tests'. Today
// is the issue's Background's, Monday 30 November 2026.
// "use_case_home_add_prophecy": the add row's dialog, closed unsaved, refusing
// a date the list has, and refused by the server. Adding one is the
// acceptance tests'.

import { THESIS, DEADLINES, TODAY, comingUpFixture, comingUp2Fixture, comingUp3Fixture, comingUp4Fixture } from "../../../stories/fixtures/components/coming-up.fixture.tsx";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { changeSpellAction } from "@/actions/passages/spell-actions.ts";
import type {
  ComingDate,
} from "@/shared/contracts/passages/dates.ts";
import { SPELL_ID } from "@/shared/domain/passages/spell.ts";
import { DATES_COPY } from "@/shared/presentation/copy/dates.ts";
import { HOME_COPY } from "@/shared/presentation/copy/home.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { dayWords } from "@/shared/presentation/dates/date-words.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";
import { grimoireIdFixture } from "../../support/id-fixtures.ts";
import { matching } from "../../support/matchers.mts";
import {
  NARROWEST_VIEWPORT,
  PHONE_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";



const LIFE = {
  id: grimoireIdFixture("7e4c1a9b-3d5f-4b8e-a2c6-0d9f1b3e5a7c"),
  name: "Life",
};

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
    id: SPELL_ID.parse(crypto.randomUUID()),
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
    applyTheme();
    await setViewport(PHONE_VIEWPORT);
  });

  describe("use_case_home_prophecies", () => {
    test("shows dates in day order on Coming up, with a leaf, countdown and quest link for each date", async () => {
      await render(comingUpFixture({ DATES }));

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

      await expect.element(leaf).toHaveTextContent("Dec 3");
      await expect
        .element(row(BIRTHDAY).getByRole(...named("link", LIFE.name)))
        .toHaveAttribute("href", `/grimoires/${LIFE.id}`);
      await expect
        .element(row(GRANT).getByRole(...named("link", THESIS.name)))
        .toHaveAttribute("href", `/grimoires/${THESIS.id}`);
    });

    test("screen readers hear each date's full day before how far off it is", {
      tags: ["discoverability"],
    }, async () => {
      await render(comingUpFixture({ DATES }));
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
      await render(comingUpFixture({ DATES }));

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
      await render(comingUp2Fixture());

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
        comingUp3Fixture({ DATES, longDate }),
      );

      await expect.element(row(longDate)).toBeVisible();
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        NARROWEST_VIEWPORT.width,
      );
    });
  });

  describe("use_case_home_add_prophecy", () => {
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
      await render(comingUpFixture({ DATES }));

      await expect.element(timeline).toBeVisible();
      await expect.element(addDate).not.toBeInTheDocument();
    });

    test("closing the dialog without adding keeps the text and returns focus to the field", {
      tags: ["keyboard-focus"],
    }, async () => {
      await render(comingUp4Fixture({ DATES }));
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
      expect(changeSpellAction).not.toHaveBeenCalled();
    });

    test("a date the list already has on that day is refused in the dialog", {
      tags: ["feedback-recovery"],
    }, async () => {
      await render(comingUp4Fixture({ DATES }));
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
      expect(changeSpellAction).not.toHaveBeenCalled();
    });

    test("a refused add stays in the dialog with the problem", {
      tags: ["feedback-recovery"],
    }, async () => {
      vi.mocked(changeSpellAction).mockResolvedValue({
        kind: "problem",
        text: PASSAGES_COPY.changeProblems.missing,
      });
      await render(comingUp4Fixture({ DATES }));
      await openDialog("Defence rehearsal");

      await dialog.getByRole(...named("button", DATES_COPY.dialog.add)).click();

      await expect
        .element(dialog.getByRole("alert"))
        .toHaveTextContent(PASSAGES_COPY.changeProblems.missing);
      await expect.element(dialog).toBeVisible();
    });
  });
});
