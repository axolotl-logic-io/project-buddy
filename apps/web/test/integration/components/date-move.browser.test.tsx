// "use_case_prophecies_passages" in use-cases/passages.md, in the browser: a list
// item moved to a Dates list opens a dialog that chooses its day, and
// saves the move with it; Cancel moves nothing. A date moved from one
// Dates list to another keeps its day and moves at once. What the move saves is the
// server tests'. Today is the issue's Background's, Monday 30 November 2026.

import { GRIMOIRE_ID, IDEAS, ABSTRACT, TODAY, DEADLINES, DATED, BIRTHDAYS, editablePassageFixture, editablePassage2Fixture } from "../../../stories/fixtures/components/date-move.fixture.tsx";
import { afterEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { changeSpellAction } from "@/actions/passages/spell-actions.ts";
import { DATES_COPY } from "@/shared/presentation/copy/dates.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { SITE_COPY } from "@/shared/presentation/copy/site.ts";
import { dayWords } from "@/shared/presentation/dates/date-words.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import { chooseOption } from "../../support/stable/combobox.browser.ts";
import { named } from "../../support/stable/named.ts";










const dialog = page.getByRole(
  ...named("dialog", PASSAGES_COPY.chooseMoveDay(DEADLINES.name)),
);

function dayButton(day: string): ReturnType<typeof page.getByRole> {
  return dialog.getByRole(...named("button", dayWords(day, TODAY).name));
}

async function moveToDeadlines(): Promise<void> {
  await render(
    editablePassageFixture(),
  );
  await page
    .getByRole("listitem")
    .filter({ hasText: ABSTRACT.text })
    .getByRole(...named("button", PASSAGES_COPY.actions("plain")))
    .click();
  await page
    .getByRole(...named("menuitem", PASSAGES_COPY.move("plain").menu))
    .click();
  await page
    .getByRole(...named("button", PASSAGES_COPY.move("plain").title))
    .click();
}

describe("date move", () => {
  afterEach(() => {
    vi.mocked(changeSpellAction).mockReset();
  });

  describe("use_case_prophecies_passages: moving into a Dates list", () => {
    test("asks for the day when moving to a Dates list, offers today first and moves the list item with the chosen day", async () => {
      await moveToDeadlines();

      await expect.element(dialog).toBeVisible();
      await expect.element(dialog.getByText(ABSTRACT.text)).toBeVisible();
      await expect
        .element(dialog.getByRole(...named("textbox", DATES_COPY.dialog.text)))
        .not.toBeInTheDocument();
      await expect.element(dayButton(TODAY)).toHaveFocus();

      await dayButton("2026-12-03").click();
      const move = holdAction(vi.mocked(changeSpellAction));
      const submit = dialog.getByRole(
        ...named("button", DATES_COPY.dialog.save),
      );
      await submit.click();

      await expect(move.called).resolves.toStrictEqual([
        {
          questId: GRIMOIRE_ID,
          listId: IDEAS.id,
          change: {
            kind: "move",
            id: ABSTRACT.id,
            destination: DEADLINES.id,
            destinationGrimoire: GRIMOIRE_ID,
            day: "2026-12-03",
          },
        },
      ]);

      await expect.element(submit).toHaveAttribute("aria-busy", "true");
      await expect.element(dialog.getByRole("status")).not.toBeInTheDocument();

      move.answer({ kind: "saved" });

      await expect.element(dialog).not.toBeInTheDocument();
      await expect
        .element(
          page.getByRole(...named("button", SITE_COPY.closeNotification)),
        )
        .not.toBeInTheDocument();
      await expect
        .element(page.getByRole(...named("button", PASSAGES_COPY.undo)))
        .not.toBeInTheDocument();
    });

    test("keeps the chosen day after a refusal and reports it only in the dialog", {
      tags: ["feedback-recovery"],
    }, async () => {
      await moveToDeadlines();
      await dayButton("2026-12-03").click();
      const submit = dialog.getByRole(
        ...named("button", DATES_COPY.dialog.save),
      );
      const move = holdAction(vi.mocked(changeSpellAction));
      await submit.click();
      const request = await move.called;
      move.answer({ kind: "problem", text: "The scroll changed. Try again." });

      await expect
        .element(dialog.getByRole("alert"))
        .toHaveTextContent("The scroll changed. Try again.");
      expect(
        page.getByRole("alert", { includeHidden: true }).elements(),
      ).toHaveLength(1);

      const retry = holdAction(vi.mocked(changeSpellAction));
      await submit.click();

      await expect(retry.called).resolves.toStrictEqual(request);

      retry.answer({ kind: "saved" });

      await expect.element(dialog).not.toBeInTheDocument();
    });

    test("moves a date from another Dates list at once, keeping its day", async () => {
      await render(
        editablePassage2Fixture(),
      );
      const move = holdAction(vi.mocked(changeSpellAction));
      await page
        .getByRole("listitem")
        .filter({ hasText: DATED.text })
        .getByRole(...named("button", PASSAGES_COPY.actions("date")))
        .click();
      await page
        .getByRole(...named("menuitem", PASSAGES_COPY.move("date").menu))
        .click();
      await page
        .getByRole(...named("button", PASSAGES_COPY.move("date").title))
        .click();

      await expect(move.called).resolves.toStrictEqual([
        {
          questId: GRIMOIRE_ID,
          listId: DEADLINES.id,
          change: {
            kind: "move",
            id: DATED.id,
            destination: BIRTHDAYS.id,
            destinationGrimoire: GRIMOIRE_ID,
          },
        },
      ]);

      move.answer({ kind: "saved" });

      await expect
        .element(
          page.getByRole(
            ...named("dialog", PASSAGES_COPY.chooseMoveDay(BIRTHDAYS.name)),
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
      expect(changeSpellAction).not.toHaveBeenCalled();
      await expect
        .element(page.getByRole("listitem").filter({ hasText: ABSTRACT.text }))
        .toBeVisible();
    });

    test("keeps the move dialog and destination after refusal, then closes quietly on retry", {
      tags: ["feedback-recovery"],
    }, async () => {
      await render(
        editablePassage2Fixture(),
      );
      await page
        .getByRole("listitem")
        .filter({ hasText: DATED.text })
        .getByRole(...named("button", PASSAGES_COPY.actions("date")))
        .click();
      await page
        .getByRole(...named("menuitem", PASSAGES_COPY.move("date").menu))
        .click();
      await page
        .getByRole(...named("button", PASSAGES_COPY.move("date").title))
        .click();

      const moveDialog = page.getByRole(
        ...named("dialog", PASSAGES_COPY.move("date").title),
      );
      const destination = moveDialog.getByRole(
        ...named("combobox", PASSAGES_COPY.fields.list),
      );
      await chooseOption(destination, BIRTHDAYS.name);
      const submit = moveDialog.getByRole(
        ...named("button", PASSAGES_COPY.move("date").title),
      );
      const first = holdAction(vi.mocked(changeSpellAction));
      await submit.click();

      await expect(first.called).resolves.toStrictEqual([
        {
          questId: GRIMOIRE_ID,
          listId: DEADLINES.id,
          change: {
            kind: "move",
            id: DATED.id,
            destination: BIRTHDAYS.id,
            destinationGrimoire: GRIMOIRE_ID,
          },
        },
      ]);

      first.answer({ kind: "problem", text: "The scroll changed. Try again." });

      await expect
        .element(moveDialog.getByRole("alert"))
        .toHaveTextContent("The scroll changed. Try again.");
      await expect.element(destination).toHaveValue(BIRTHDAYS.name);
      await expect.element(moveDialog).toBeVisible();

      const retry = holdAction(vi.mocked(changeSpellAction));
      await submit.click();

      await expect(retry.called).resolves.toStrictEqual([
        {
          questId: GRIMOIRE_ID,
          listId: DEADLINES.id,
          change: {
            kind: "move",
            id: DATED.id,
            destination: BIRTHDAYS.id,
            destinationGrimoire: GRIMOIRE_ID,
          },
        },
      ]);

      retry.answer({ kind: "saved" });

      await expect.element(moveDialog).not.toBeInTheDocument();
      await expect.element(submit).not.toBeInTheDocument();
      await expect
        .element(
          page.getByRole(...named("button", SITE_COPY.closeNotification)),
        )
        .not.toBeInTheDocument();
      await expect
        .element(page.getByRole(...named("button", PASSAGES_COPY.undo)))
        .not.toBeInTheDocument();
    });
  });
});
