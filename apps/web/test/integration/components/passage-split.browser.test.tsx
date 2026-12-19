// "use_case_split_spell" in use-cases/passages.md, in the browser: a list
// item's menu opens the Split dialog, which shows the item, starts with two
// parts, takes more, and checks every part before it saves. What the split
// saves is the server tests'.

import { GRIMOIRE_ID, PASSAGE, editablePassageFixture } from "../../../stories/fixtures/components/passage-split.fixture.tsx";
import { afterEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { changeSpellAction } from "@/actions/passages/spell-actions.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import { SPELL_ID } from "@/shared/domain/passages/spell.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { savedWithHistory } from "../passages/saved-passage-change.ts";
import { pasteText } from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";



const status = page.getByRole("status").filter({ hasText: "split into" });
const COPY = PASSAGES_COPY.split(PASSAGE.type);
const SHOP = "Buy flour, yeast and salt";
// Parts beyond the two a split starts with, by number.
const THIRD = 3;
const FOURTH = 4;

function task(text: string, more: Partial<Spell> = {}): Spell {
  return {
    id: SPELL_ID.parse(crypto.randomUUID()),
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

function list(contents: readonly Spell[]): React.JSX.Element {
  return (
    editablePassageFixture({ contents })
  );
}

function actions(): ReturnType<typeof page.getByRole> {
  return page
    .getByRole("listitem")
    .filter({ hasText: SHOP })
    .getByRole(...named("button", PASSAGES_COPY.actions(PASSAGE.type)));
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
    vi.mocked(changeSpellAction).mockReset();
  });

  describe("use_case_split_spell", () => {
    test("shows the task on Split, takes a part for each new task and saves them", async () => {
      vi.mocked(changeSpellAction).mockResolvedValue(
        savedWithHistory(GRIMOIRE_ID, PASSAGE.id, PASSAGE.version + 1),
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

      expect(changeSpellAction).toHaveBeenCalledWith({
        questId: GRIMOIRE_ID,
        listId: PASSAGE.id,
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

      expect(changeSpellAction).not.toHaveBeenCalled();
      await expect.element(part(2)).toHaveFocus();
      await expect
        .element(part(2))
        .toHaveAccessibleDescription(
          PASSAGES_COPY.changeProblems["invalid-text"],
        );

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
      expect(changeSpellAction).not.toHaveBeenCalled();
    });

    test("a checked-off task offers no Split", {
      tags: ["discoverability"],
    }, async () => {
      await render(list([task(SHOP, { checkedOff: true })]));
      await actions().click();

      await expect
        .element(
          page.getByRole(
            ...named("menuitem", PASSAGES_COPY.removeSpell(PASSAGE.type)),
          ),
        )
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("menuitem", COPY.title)))
        .not.toBeInTheDocument();
    });
  });
});
