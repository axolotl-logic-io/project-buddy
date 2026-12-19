// "use_case_prophecies_passages" and "use_case_set_up_passage" in use-cases/passages.md, on
// a quest's overview in the browser: New list offers Dates; a Dates list's
// section shows its dates of today or later, each with its leaf; and its
// Add opens the Add a date dialog. What each change saves is the server tests'. Today is the issue's
// Background's, Monday 30 November 2026, as the mocked date store says.

import { beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { changeSpellAction } from "@/actions/passages/spell-actions.ts";
import GrimoirePage from "@/app/grimoires/[grimoireId]/page.tsx";
import { getGrimoire } from "@/server/reads/grimoires/grimoire-reads.ts";
import { listGrimoirePeople } from "@/server/reads/grimoires/membership-reads.ts";
import { readPassagePins } from "@/server/reads/passages/passage-pin-reads.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import { readSpellsNow } from "@/server/reads/passages/spell-reads.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { SPELL_ID } from "@/shared/domain/passages/spell.ts";
import { DATES_COPY } from "@/shared/presentation/copy/dates.ts";
import { GRIMOIRE_OVERVIEW_COPY } from "@/shared/presentation/copy/grimoire-overview.ts";
import { dayWords } from "@/shared/presentation/dates/date-words.ts";
import { FOX_GRIMOIRE } from "../../../../../stories/fixtures/app/grimoire-pages.fixture.ts";
import { inPageFrame } from "../../../../../stories/fixtures/app/page-frame.fixture.tsx";
import { holdAction } from "../../../../support/hold-action-test-kit.ts";
import { newPassageKindName } from "../../../../support/parts/new-list/names.ts";
import {
  LAPTOP_VIEWPORT,
  setViewport,
} from "../../../../support/stable/browser.ts";
import { named } from "../../../../support/stable/named.ts";
import {
  SIGNED_IN_USER,
  signInAs,
} from "../../../auth/current-user-test-kit.ts";
import {
  mockGrimoireOverview,
  PHRASES,
  TASKS,
} from "../../../grimoires/grimoire-overview-fixtures.ts";
import { savedWithHistory } from "../../../passages/saved-passage-change.ts";

vi.mock(
  import("@/server/auth/current-user.ts"),
  () => import("../../../auth/current-user-test-kit.ts"),
);
vi.mock(import("@/server/reads/grimoires/grimoire-reads.ts"), () => ({
  getGrimoire:
    vi.fn<
      typeof import("@/server/reads/grimoires/grimoire-reads.ts").getGrimoire
    >(),
}));
vi.mock(
  import("next/navigation"),
  () => import("../../../components/router-test-kit.ts"),
);

const TODAY = "2026-11-30";
const DEADLINES: Passage = {
  id: PASSAGE_ID.parse("6d0b4f8a-2e5c-4b9d-a1f3-7c5e9a1d3b6f"),
  position: 2,
  name: "Deadlines",
  type: "date",
  version: 4,
};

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

const DATES = [
  date("Committee meeting", "2026-11-18"),
  date("Advisor check-in", TODAY),
  date("Conference abstract due", "2026-12-03"),
];

const section = page.getByRole(...named("region", DEADLINES.name));
const addDate = section.getByRole(
  ...named(
    "button",
    GRIMOIRE_OVERVIEW_COPY.addTo(DEADLINES.type, DEADLINES.name),
  ),
);
const dialog = page.getByRole(
  ...named("dialog", DATES_COPY.dialog.addTitle(DEADLINES.name)),
);

function dayButton(day: string): ReturnType<typeof page.getByRole> {
  return dialog.getByRole(...named("button", dayWords(day, TODAY).name));
}

async function openThesis(): Promise<void> {
  vi.mocked(getGrimoire).mockResolvedValue(FOX_GRIMOIRE);
  const params = Promise.resolve({ grimoireId: FOX_GRIMOIRE.id });
  const content = await GrimoirePage({
    params,
    searchParams: Promise.resolve({ section: undefined }),
  });
  await render(inPageFrame(content));
}

describe("dates section", () => {
  beforeEach(async () => {
    await setViewport(LAPTOP_VIEWPORT);
    signInAs(SIGNED_IN_USER);
    mockGrimoireOverview();
    vi.mocked(listGrimoirePeople).mockResolvedValue(undefined);
    vi.mocked(readPassages).mockResolvedValue([TASKS, PHRASES, DEADLINES]);
    vi.mocked(readPassagePins).mockResolvedValue([
      { id: TASKS.id, row: null },
      { id: PHRASES.id, row: null },
      { id: DEADLINES.id, row: null },
    ]);
    const others = vi.mocked(readSpellsNow).getMockImplementation();
    vi.mocked(readSpellsNow).mockImplementation((user, quest, listId) => {
      if (listId === DEADLINES.id) {
        return Promise.resolve(DATES);
      }
      return others?.(user, quest, listId) ?? Promise.resolve([]);
    });
    vi.mocked(changeSpellAction).mockReset();
  });

  describe("use_case_prophecies_passages: on the quest's overview", () => {
    test("a Dates list's section shows its dates of today and later, each with its leaf, and leaves out the past ones", async () => {
      await openThesis();

      await expect.element(section).toBeVisible();

      const texts = section
        .getByRole(...named("list", DEADLINES.name))
        .getByRole("listitem")
        .elements()
        .map((each) => each.textContent);

      expect(texts).toHaveLength(2);
      expect(texts[0]).toContain("Advisor check-in");
      expect(texts[1]).toContain("Conference abstract due");
      await expect
        .element(section.getByText("Committee meeting"))
        .not.toBeInTheDocument();
      await expect
        .element(
          section.getByRole(
            ...named(
              "button",
              DATES_COPY.changeDay(
                "Conference abstract due",
                dayWords("2026-12-03", TODAY),
              ),
            ),
          ),
        )
        .toBeVisible();
    });

    test("a Dates list's section's Add opens the Add a date dialog and adds the date", {
      tags: ["discoverability", "keyboard-focus"],
    }, async () => {
      await openThesis();
      await addDate.click();

      await expect.element(dialog).toBeVisible();

      const text = dialog.getByRole(
        ...named("textbox", DATES_COPY.dialog.text),
      );

      await expect.element(text).toHaveValue("");

      await text.fill("Abstract due");
      await dayButton("2026-12-03").click();
      const add = holdAction(vi.mocked(changeSpellAction));
      await dialog.getByRole(...named("button", DATES_COPY.dialog.add)).click();

      await expect(add.called).resolves.toStrictEqual([
        {
          questId: FOX_GRIMOIRE.id,
          listId: DEADLINES.id,
          change: { kind: "add", text: "Abstract due", day: "2026-12-03" },
        },
      ]);

      add.answer(
        savedWithHistory(FOX_GRIMOIRE.id, DEADLINES.id, DEADLINES.version + 1),
      );

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(addDate).toHaveFocus();
    });

    test("closes the dialog on Escape, adds nothing and returns focus to Add", {
      tags: ["feedback-recovery", "keyboard-focus"],
    }, async () => {
      await openThesis();
      await addDate.click();

      await expect.element(dialog).toBeVisible();

      await userEvent.keyboard("{Escape}");

      await expect.element(dialog).not.toBeInTheDocument();
      expect(changeSpellAction).not.toHaveBeenCalled();
      await expect.element(addDate).toHaveFocus();
    });
  });

  describe("use_case_set_up_passage: New list", () => {
    test("offers Dates among the kinds of list", {
      tags: ["discoverability"],
    }, async () => {
      await openThesis();
      await page
        .getByRole(
          ...named("button", GRIMOIRE_OVERVIEW_COPY.allPassages.newPassage),
        )
        .click();

      await expect
        .element(
          page
            .getByRole(
              ...named("dialog", GRIMOIRE_OVERVIEW_COPY.newPassage.title),
            )
            .getByRole(...named("radio", newPassageKindName("date"))),
        )
        .toBeVisible();
    });
  });
});
