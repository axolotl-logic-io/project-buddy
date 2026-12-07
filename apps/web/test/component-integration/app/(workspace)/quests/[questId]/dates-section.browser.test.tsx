// "use_case_date_lists" and "use_case_set_up_list" in use-cases/lists.md, on
// a quest's overview in the browser: New list offers Dates; a Dates list's
// section shows its dates of today or later, each with its leaf; and its
// Add, or the add box with the Dates list chosen, opens the Add a date
// dialog. What each change saves is the server tests'. Today is the issue's
// Background's, Monday 30 November 2026, as the mocked date store says.

import { beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import QuestLayout from "@/app/(stream)/(site)/(workspace)/quests/[questId]/(overview)/layout.tsx";
import { QuestContent } from "@/app/(stream)/(site)/(workspace)/quests/[questId]/(overview)/quest-page.tsx";
import { dayWords } from "@/components/date-words.ts";
import { LIST_ID } from "@/lists/list.ts";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import { type ListItem, readListItemsNow } from "@/lists/list-item-store.ts";
import { readListPins } from "@/lists/list-pin-store.ts";
import { type List, readLists } from "@/lists/list-store.ts";
import { listPerformances } from "@/performances/performance-store.ts";
import { listQuestPeople } from "@/quests/membership-store.ts";
import { getQuest } from "@/quests/store.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { holdAction } from "../../../../../support/hold-action-test-kit.ts";
import { newListKindName } from "../../../../../support/parts/new-list/names.ts";
import {
  LAPTOP_VIEWPORT,
  setViewport,
} from "../../../../../support/stable/browser.ts";
import { named } from "../../../../../support/stable/named.ts";
import {
  SIGNED_IN_USER,
  signInAs,
} from "../../../../auth/current-user-test-kit.ts";
import {
  mockQuestOverview,
  PHRASES,
  TASKS,
} from "../../../../quests/quest-overview-fixtures.ts";
import { inWorkspace } from "../../../workspace-test-kit.tsx";
import { FOX_QUEST } from "../../page-fixtures.ts";

vi.mock(
  import("@/auth/current-user.ts"),
  () => import("../../../../auth/current-user-test-kit.ts"),
);
vi.mock(import("@/quests/store.ts"), () => ({
  getQuest: vi.fn<typeof import("@/quests/store.ts").getQuest>(),
}));
vi.mock(
  import("next/navigation"),
  () => import("../../../../components/router-test-kit.ts"),
);

const TODAY = "2026-11-30";
const DEADLINES: List = {
  id: LIST_ID.parse("6d0b4f8a-2e5c-4b9d-a1f3-7c5e9a1d3b6f"),
  position: 2,
  name: "Deadlines",
  type: "date",
  version: 4,
};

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

const DATES = [
  date("Committee meeting", "2026-11-18"),
  date("Advisor check-in", TODAY),
  date("Conference abstract due", "2026-12-03"),
];

const AddBox: typeof QUEST_OVERVIEW_COPY.addBox = QUEST_OVERVIEW_COPY.addBox;
const addBox = page.getByRole(...named("form", AddBox.label));
const section = page.getByRole(...named("region", DEADLINES.name));
const dialog = page.getByRole(
  ...named("dialog", DATES_COPY.dialog.addTitle(DEADLINES.name)),
);

function dayButton(day: string): ReturnType<typeof page.getByRole> {
  return dialog.getByRole(...named("button", dayWords(day, TODAY).name));
}

async function openThesis(): Promise<void> {
  vi.mocked(getQuest).mockResolvedValue(FOX_QUEST);
  const params = Promise.resolve({ questId: FOX_QUEST.id });
  const content = await QuestContent({
    params,
    searchParams: Promise.resolve({ section: undefined }),
  });
  await render(
    inWorkspace(<QuestLayout params={params}>{content}</QuestLayout>),
  );
}

describe("dates section", () => {
  beforeEach(async () => {
    await setViewport(LAPTOP_VIEWPORT);
    signInAs(SIGNED_IN_USER);
    mockQuestOverview();
    vi.mocked(listQuestPeople).mockResolvedValue(undefined);
    vi.mocked(listPerformances).mockResolvedValue([]);
    vi.mocked(readLists).mockResolvedValue([TASKS, PHRASES, DEADLINES]);
    vi.mocked(readListPins).mockResolvedValue([
      TASKS.id,
      PHRASES.id,
      DEADLINES.id,
    ]);
    const others = vi.mocked(readListItemsNow).getMockImplementation();
    vi.mocked(readListItemsNow).mockImplementation((user, quest, listId) => {
      if (listId === DEADLINES.id) {
        return Promise.resolve(DATES);
      }
      return others?.(user, quest, listId) ?? Promise.resolve([]);
    });
    vi.mocked(changeListItemAction).mockReset();
  });

  describe("use_case_date_lists: on the quest's overview", () => {
    test("a Dates list's section shows its dates of today and later, each with its leaf", async () => {
      await openThesis();

      await expect.element(section).toBeVisible();

      const texts = section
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
                dayWords("2026-12-03", TODAY).name,
              ),
            ),
          ),
        )
        .toBeVisible();
    });

    test("the add box, with the Dates list chosen, opens the Add a date dialog on its text", async () => {
      await openThesis();
      await addBox.getByRole(...named("radio", DEADLINES.name)).click();
      const field = addBox.getByRole(
        ...named("searchbox", LIST_PAGE_COPY.searchIn("date", DEADLINES.name)),
      );
      await field.fill("Abstract due");
      await userEvent.keyboard("{Enter}");

      await expect.element(dialog).toBeVisible();
      await expect
        .element(dialog.getByRole(...named("textbox", DATES_COPY.dialog.text)))
        .toHaveValue("Abstract due");
      await expect.element(dayButton(TODAY)).toHaveFocus();

      await dayButton("2026-12-03").click();
      const add = holdAction(vi.mocked(changeListItemAction));
      await dialog.getByRole(...named("button", DATES_COPY.dialog.add)).click();

      await expect(add.called).resolves.toStrictEqual([
        {
          questId: FOX_QUEST.id,
          listId: DEADLINES.id,
          change: { kind: "add", text: "Abstract due", day: "2026-12-03" },
        },
      ]);

      add.answer({ kind: "saved", undoVersion: DEADLINES.version + 1 });

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(field).toHaveValue("");
      await expect.element(field).toHaveFocus();
    });

    test("closes the dialog on Escape, adds nothing and keeps the add box's text", {
      tags: ["feedback-recovery"],
    }, async () => {
      await openThesis();
      await addBox.getByRole(...named("radio", DEADLINES.name)).click();
      const field = addBox.getByRole(
        ...named("searchbox", LIST_PAGE_COPY.searchIn("date", DEADLINES.name)),
      );
      await field.fill("Abstract due");
      await userEvent.keyboard("{Enter}");

      await expect.element(dialog).toBeVisible();

      await userEvent.keyboard("{Escape}");

      await expect.element(dialog).not.toBeInTheDocument();
      expect(changeListItemAction).not.toHaveBeenCalled();
      await expect.element(field).toHaveValue("Abstract due");
    });

    test("a Dates list's section's Add opens the Add a date dialog", {
      tags: ["discoverability"],
    }, async () => {
      await openThesis();
      await section
        .getByRole(
          ...named("button", QUEST_OVERVIEW_COPY.addTo("date", DEADLINES.name)),
        )
        .click();

      await expect.element(dialog).toBeVisible();
      await expect
        .element(dialog.getByRole(...named("textbox", DATES_COPY.dialog.text)))
        .toHaveValue("");
    });
  });

  describe("use_case_set_up_list: New list", () => {
    test("offers Dates among the kinds of list", {
      tags: ["discoverability"],
    }, async () => {
      await openThesis();
      await addBox.getByRole(...named("button", AddBox.newList)).click();

      await expect
        .element(
          page
            .getByRole(...named("dialog", QUEST_OVERVIEW_COPY.newList.title))
            .getByRole(...named("radio", newListKindName("date"))),
        )
        .toBeVisible();
    });
  });
});
