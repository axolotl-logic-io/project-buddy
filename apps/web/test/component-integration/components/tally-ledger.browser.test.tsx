// "use_case_home_tallies": Home's day ledger of tallies, each day's total
// changed in place on the last seven dates, and Increment adding to today's.

import { afterEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { TallyLedger } from "@/components/tally-ledger.tsx";
import { LIST_ID } from "@/lists/list.ts";
import {
  incrementTallyAction,
  setTallyDayAction,
} from "@/tallies/tally-actions.ts";
import { TALLIES_COPY } from "@/ui/copy/tallies.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import {
  LAPTOP_VIEWPORT,
  PHONE_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { containing, named } from "../../support/stable/named.ts";
import {
  BOOKS,
  TALLY_QUEST,
  WORDS,
  WORDS_ID,
} from "../tallies/tally-quest-fixtures.ts";

function cell(
  tally: string,
  weekday: string,
  day: string,
  total: string,
): ReturnType<typeof page.getByRole> {
  return page.getByRole(
    ...named("button", TALLIES_COPY.cell(tally, weekday, day, total)),
  );
}

describe("tally ledger", () => {
  afterEach(async () => {
    await setViewport(LAPTOP_VIEWPORT);
  });

  describe("use_case_home_tallies", () => {
    test("the ledger links each quest and shows each tally's days and total", {
      tags: ["discoverability"],
    }, async () => {
      await render(<TallyLedger quests={[TALLY_QUEST]} />);

      await expect
        .element(page.getByRole(...named("table", TALLIES_COPY.heading)))
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("link", TALLY_QUEST.quest.name)))
        .toHaveAttribute("href", `/quests/${TALLY_QUEST.quest.id}`);
      await expect
        .element(page.getByText(TALLIES_COPY.tallyCount(2)))
        .toBeVisible();
      // Decimal places show only when they aren't 0.
      await expect.element(cell(WORDS, "Tue", "24", "250")).toBeVisible();
      await expect.element(cell(WORDS, "Mon", "23", "1,500.5")).toBeVisible();
      await expect.element(cell(WORDS, "Sat", "21", "-12")).toBeVisible();
      await expect.element(cell(BOOKS, "Tue", "24", "0")).toBeVisible();

      const words = page.getByRole("row").filter({
        has: page.getByRole(...named("rowheader", containing(WORDS))),
      });
      const books = page.getByRole("row").filter({
        has: page.getByRole(...named("rowheader", containing(BOOKS))),
      });

      await expect
        .element(
          words.getByRole(
            ...named("button", TALLIES_COPY.cell(WORDS, "Tue", "24", "250")),
          ),
        )
        .toBeVisible();
      await expect
        .element(
          books.getByRole(
            ...named("button", TALLIES_COPY.cell(BOOKS, "Tue", "24", "0")),
          ),
        )
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("rowheader", containing(WORDS))))
        .toHaveTextContent(`${WORDS}${TALLIES_COPY.total} 4,738.5`);
    });

    test("an essay shows signed day totals and has no Increment or editable cells", {
      tags: ["discoverability"],
    }, async () => {
      const title = "Rivers Remembered";
      const id = LIST_ID.parse(crypto.randomUUID());
      await render(
        <TallyLedger
          quests={[
            {
              ...TALLY_QUEST,
              essays: [
                {
                  id,
                  title,
                  count: 372,
                  days: [
                    { date: "2026-11-23", total: -40 },
                    { date: TALLY_QUEST.today, total: 412 },
                  ],
                },
              ],
            },
          ]}
        />,
      );
      const row = page.getByRole("row").filter({
        has: page.getByRole(...named("link", title)),
      });

      await expect
        .element(
          row.getByRole("rowheader").getByText("372 words", { exact: true }),
        )
        .toBeVisible();
      await expect
        .element(row.getByRole(...named("cell", "−40")))
        .toBeVisible();
      await expect
        .element(row.getByRole(...named("cell", "+412")))
        .toBeVisible();
      await expect.element(row.getByRole("button")).not.toBeInTheDocument();
      await expect
        .element(
          page.getByRole(
            ...named("button", `${TALLIES_COPY.increment} ${WORDS}`),
          ),
        )
        .toBeVisible();
    });

    test("a day's total opens a field that sets it", {
      tags: ["product-outcome"],
    }, async () => {
      const save = holdAction(vi.mocked(setTallyDayAction));
      await render(<TallyLedger quests={[TALLY_QUEST]} />);

      await cell(WORDS, "Mon", "23", "1,500.5").click();
      const field = page.getByRole(
        ...named("spinbutton", TALLIES_COPY.dayTotal(WORDS, "Mon", "23")),
      );

      await expect.element(field).toHaveDisplayValue("1500.5");

      await field.fill("-3.25");
      await page.getByRole(...named("button", TALLIES_COPY.save)).click();

      await expect(save.called).resolves.toStrictEqual([
        {
          questId: TALLY_QUEST.quest.id,
          id: WORDS_ID,
          date: "2026-11-23",
          total: "-3.25",
        },
      ]);
      expect(setTallyDayAction).toHaveBeenCalledTimes(1);

      save.answer({ kind: "saved" });

      await expect.element(field).not.toBeInTheDocument();
      expect(incrementTallyAction).not.toHaveBeenCalled();
    });

    test("opens a field on Increment and shows the new total for today before the server replies", {
      tags: ["product-outcome"],
    }, async () => {
      const add = holdAction(vi.mocked(incrementTallyAction));
      await render(<TallyLedger quests={[TALLY_QUEST]} />);

      await page
        .getByRole(...named("button", `${TALLIES_COPY.increment} ${WORDS}`))
        .click();
      const field = page.getByRole(
        ...named("spinbutton", TALLIES_COPY.incrementBy(WORDS)),
      );

      await expect.element(field).toHaveFocus();

      await field.fill("0.5");
      await page.getByRole(...named("button", TALLIES_COPY.add)).click();

      await expect(add.called).resolves.toStrictEqual([
        { questId: TALLY_QUEST.quest.id, id: WORDS_ID, amount: "0.5" },
      ]);
      expect(incrementTallyAction).toHaveBeenCalledTimes(1);
      await expect.element(field).not.toBeInTheDocument();
      await expect.element(cell(WORDS, "Tue", "24", "250.5")).toBeVisible();
      await expect
        .element(page.getByRole(...named("rowheader", containing(WORDS))))
        .toHaveTextContent(`${WORDS}${TALLIES_COPY.total} 4,739`);
      await expect.element(page.getByText(TALLIES_COPY.saved)).toBeVisible();

      add.answer({ kind: "saved" });

      await expect.element(page.getByText(TALLIES_COPY.saved)).toBeVisible();
    });

    test("closes a field on Escape without saving, and takes back a refused amount and explains the refusal", {
      tags: ["keyboard-focus"],
    }, async () => {
      const add = holdAction(vi.mocked(incrementTallyAction));
      await render(<TallyLedger quests={[TALLY_QUEST]} />);
      const increment = page.getByRole(
        ...named("button", `${TALLIES_COPY.increment} ${WORDS}`),
      );
      const field = page.getByRole(
        ...named("spinbutton", TALLIES_COPY.incrementBy(WORDS)),
      );

      await increment.click();

      await expect.element(field).toHaveFocus();

      await userEvent.keyboard("{Escape}");

      await expect.element(field).not.toBeInTheDocument();

      await increment.click();
      await field.fill("1");
      await page.getByRole(...named("button", TALLIES_COPY.add)).click();

      await expect.element(cell(WORDS, "Tue", "24", "251")).toBeVisible();

      add.answer({ kind: "problem", text: TALLIES_COPY.problems["too-large"] });

      await expect
        .element(page.getByText(TALLIES_COPY.problems["too-large"]))
        .toBeVisible();
      await expect.element(cell(WORDS, "Tue", "24", "250")).toBeVisible();
      await expect.element(field).toHaveDisplayValue("1");
      await expect
        .element(page.getByText(TALLIES_COPY.saved))
        .not.toBeInTheDocument();
    });

    test("on a phone nothing scrolls sideways", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(PHONE_VIEWPORT);
      await render(<TallyLedger quests={[TALLY_QUEST]} />);

      await expect.element(cell(WORDS, "Tue", "24", "250")).toBeVisible();
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        PHONE_VIEWPORT.width,
      );
    });

    test("without a tally there is nothing to count yet", {
      tags: ["product-outcome"],
    }, async () => {
      await render(<TallyLedger quests={[]} />);

      await expect
        .element(page.getByText(TALLIES_COPY.noTallies))
        .toBeVisible();
      await expect.element(page.getByRole("table")).not.toBeInTheDocument();
    });
  });
});
