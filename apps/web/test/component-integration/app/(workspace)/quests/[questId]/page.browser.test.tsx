import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import QuestLayout from "@/app/(workspace)/quests/[questId]/(overview)/layout.tsx";
import { QuestContent } from "@/app/(workspace)/quests/[questId]/(overview)/quest-page.tsx";
import { readEssayOutline } from "@/essays/essay-store.ts";
import { readEssayTools } from "@/essays/essay-word-store.ts";
import { essayExportPath } from "@/essays/paragraph.ts";
import { ITEM_LIST_TYPE, LIST_ID, type ListType } from "@/lists/list.ts";
import { saveListAction } from "@/lists/list-actions.ts";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import { type ListItem, readListItemsNow } from "@/lists/list-item-store.ts";
import {
  pinListAction,
  placePinnedListAction,
} from "@/lists/list-pin-actions.ts";
import { readListPins } from "@/lists/list-pin-store.ts";
import { type List, readLists } from "@/lists/list-store.ts";
import { startPerformanceAction } from "@/performances/performance-actions.ts";
import { listPerformances } from "@/performances/performance-store.ts";
import { listQuestPeople } from "@/quests/membership-store.ts";
import { getQuest, type Quest } from "@/quests/store.ts";
import { BUILT_IN_RITES } from "@/rites/rite.ts";
import { listRites } from "@/rites/rite-store.ts";
import { readTaskHistoryNow } from "@/streaks/streak-store.ts";
import type { TaskHistory } from "@/streaks/streaks.ts";
import { EDITABLE_LIST_COPY } from "@/ui/copy/editable-list.ts";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { PERFORMANCE_COPY } from "@/ui/copy/performances.ts";
import { QUEST_MEMBERS_COPY } from "@/ui/copy/quest-members.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { QUEST_SIDEBAR_COPY } from "@/ui/copy/quest-sidebar.ts";
import { QUEST_STATUS_COPY } from "@/ui/copy/quest-status.ts";
import { REORDER_COPY } from "@/ui/copy/reorder.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { holdAction } from "../../../../../support/hold-action-test-kit.ts";
import { newListKindName } from "../../../../../support/parts/new-list/names.ts";
import { questPanel } from "../../../../../support/parts/quest-panel/browser.ts";
import {
  boxOf,
  boxOfNow,
  LAPTOP_VIEWPORT,
  NARROWEST_VIEWPORT,
  reduceMotion,
  setViewport,
} from "../../../../../support/stable/browser.ts";
import { chooseOption } from "../../../../../support/stable/combobox.browser.ts";
import { named } from "../../../../../support/stable/named.ts";
import {
  SIGNED_IN_USER,
  signInAs,
} from "../../../../auth/current-user-test-kit.ts";
import { replace } from "../../../../components/router-test-kit.ts";
import { PERFORMANCE } from "../../../../performances/performance-test-kit.tsx";
import {
  DONE_TASK,
  FIRST_TASK,
  FOURTH_TASK,
  mockQuestOverview,
  PHRASES,
  TASKS,
} from "../../../../quests/quest-overview-fixtures.ts";
import {
  SKETCH,
  SKETCH_ID,
} from "../../../../streaks/streak-quest-fixtures.ts";
import { applyTheme } from "../../../../themes/theme-test-kit.ts";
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

const LIST: List = {
  id: LIST_ID.parse("a0c7c952-9f82-4640-9584-45e01b0c2513"),
  position: 0,
  name: "Bench",
  type: "task",
  version: 0,
};

// A quest's check-offs of its stretch: a day missed on 2026-11-14 and
// 2026-11-16, and today, 2026-11-18, with the stretch not done yet.
const HISTORY: TaskHistory = {
  today: "2026-11-18",
  timeZone: "UTC",
  checkOffs: [
    {
      number: 1,
      dates: [
        "2026-11-10",
        "2026-11-11",
        "2026-11-12",
        "2026-11-13",
        "2026-11-15",
        "2026-11-17",
      ],
    },
  ],
};

// An unpinned task list after Tasks and Phrases, with one open task.
const CHORES: List = {
  id: LIST_ID.parse("6a1f0c2e-3b4d-4e5f-8a9b-0c1d2e3f4a5b"),
  position: 2,
  name: "Chores",
  type: "task",
  version: 0,
};
const CHORE: ListItem = {
  id: LIST_ITEM_ID.parse("7b2a1d3f-4c5e-4f6a-9b0c-1d2e3f4a5b6c"),
  text: "Find subtitles for the film night",
  taskNumber: 40,
  checkedOff: false,
  recurring: false,
  cadence: "daily",
  day: null,
  createdAt: new Date("2026-11-20T09:00:00Z"),
};

// Has the quest's Overview hold Tasks and Phrases, pinned, and Chores,
// unpinned.
function mockChores(): void {
  mockQuestOverview();
  const items = vi.mocked(readListItemsNow).getMockImplementation();
  vi.mocked(readLists).mockResolvedValue([TASKS, PHRASES, CHORES]);
  vi.mocked(readListItemsNow).mockImplementation(
    (user, quest, listId, ...rest) => {
      if (listId === CHORES.id) {
        return Promise.resolve([CHORE]);
      }
      if (items === undefined) {
        return Promise.resolve([]);
      }
      return items(user, quest, listId, ...rest);
    },
  );
}

// The names of the pinned lists, in their order.
function pinnedNames(): (string | null)[] {
  return page
    .getByRole(...named("list", QUEST_OVERVIEW_COPY.pinned.title))
    .getByRole("heading", { level: 4 })
    .elements()
    .map((heading) => heading.textContent);
}

const ONE_SECOND_MS = 1000;
const CHOSEN_BREAK_MINUTES = 15;

async function open(
  quest: Quest,
  section?: string,
  panel?: string,
): Promise<void> {
  vi.mocked(getQuest).mockResolvedValue(quest);
  const params = Promise.resolve({ questId: quest.id });
  const content = await QuestContent({
    params,
    searchParams: Promise.resolve({ section, panel }),
  });
  await render(
    inWorkspace(<QuestLayout params={params}>{content}</QuestLayout>),
  );
}

// The quest panel's link to the quest's Members, named and then hinted.
const MEMBERS_LINK = new RegExp(`^${QUEST_MEMBERS_COPY.heading}`, "u");
// The pinned time left while the quest's Timer runs its first work.
const TIME_LEFT = new RegExp(
  `^${QUEST_SIDEBAR_COPY.timeLeft(TIMER_COPY.phase("work"), String.raw`\d+:\d{2}`)}$`,
  "u",
);
// The Pinned and All lists sections, named and then counted.
const PINNED_SECTION = new RegExp(`^${QUEST_OVERVIEW_COPY.pinned.title} `, "u");
const ALL_LISTS_SECTION = new RegExp(
  `^${QUEST_OVERVIEW_COPY.allLists.title} `,
  "u",
);

// The heading the overview no longer has: recurring tasks show in their lists.
const TODAY_HEADING = /^Today/u;
// The stretch's streak: done today, after a day missed on 2026-11-20.
const STRETCH_STREAK = "4-day streak";

// The New list dialog's title on either step.
const NEW_LIST_TITLE = /^New /u;

// A cadence menu's button, named Repeat and then the cadence.
const REPEAT_BUTTON = /^Repeat:/u;

// The rite dialog's choices, named for the rite and then its first message.
const BRAINSTORM_CHOICE = /^Brainstorm/u;

describe("quest Overview", () => {
  beforeEach(async () => {
    await setViewport(LAPTOP_VIEWPORT);
    signInAs(SIGNED_IN_USER);
    vi.mocked(readLists).mockResolvedValue([LIST]);
    vi.mocked(readListPins).mockResolvedValue([{ id: LIST.id, row: null }]);
    vi.mocked(listQuestPeople).mockResolvedValue(undefined);
    vi.mocked(listPerformances).mockResolvedValue([]);
    vi.mocked(readTaskHistoryNow).mockResolvedValue(HISTORY);
    vi.mocked(listRites).mockResolvedValue([]);
  });

  afterEach(async () => {
    await setViewport(LAPTOP_VIEWPORT);
  });

  test("use_case_open_quest", { tags: ["discoverability"] }, async () => {
    vi.mocked(listRites).mockResolvedValue([...BUILT_IN_RITES]);
    await open(FOX_QUEST);

    await expect
      .element(
        page
          .getByRole(...named("region", PINNED_SECTION))
          .getByRole(...named("link", LIST.name)),
      )
      .toHaveAttribute("href", `/quests/${FOX_QUEST.id}?section=${LIST.id}`);
    await expect
      .element(
        page.getByRole(
          ...named("button", QUEST_OVERVIEW_COPY.performRiteOn(LIST.name)),
        ),
      )
      .toBeVisible();
    await expect
      .element(page.getByRole(...named("link", MEMBERS_LINK)))
      .toHaveAttribute("href", `/quests/${FOX_QUEST.id}?section=members`);
    await expect
      .element(page.getByRole(...named("textbox", PERFORMANCE_COPY.message)))
      .not.toBeInTheDocument();
  });

  test("a single pinned list fills the width of Pinned", {
    tags: ["visual-pointer"],
  }, async () => {
    await open(FOX_QUEST);
    const pinned = page.getByRole(...named("region", PINNED_SECTION));
    const card = await boxOf(pinned.getByRole(...named("region", LIST.name)));
    const section = boxOfNow(pinned);

    expect(card.left).toBeCloseTo(section.left);
    expect(card.right).toBeCloseTo(section.right);
  });

  test("use_case_open_quest: a pinned list shows only its open tasks and drops one once it is checked off", async () => {
    mockQuestOverview();
    const checkOff = holdAction(vi.mocked(changeListItemAction));
    await open(FOX_QUEST);
    const section = page.getByRole(...named("region", TASKS.name));
    const openTasks = section.getByRole(...named("list", TASKS.name));

    await expect.element(section.getByText("5 open")).toBeVisible();
    await expect.element(openTasks.getByText(FOURTH_TASK.text)).toBeVisible();
    await expect
      .element(section.getByText(DONE_TASK.text))
      .not.toBeInTheDocument();
    await expect
      .element(section.getByRole(...named("list", LISTS_COPY.done)))
      .not.toBeInTheDocument();
    await expect
      .element(section.getByRole(...named("link", TASKS.name)))
      .toHaveAttribute("href", `/quests/${FOX_QUEST.id}?section=${TASKS.id}`);

    await section
      .getByRole("listitem")
      .filter({ hasText: FIRST_TASK.text })
      .getByRole(...named("checkbox", LISTS_COPY.checkOff))
      .click();

    // Until the saved check-off comes back with the page.
    await expect
      .element(section.getByText(FIRST_TASK.text))
      .not.toBeInTheDocument();
    await expect.element(openTasks.getByText(FOURTH_TASK.text)).toBeVisible();
    await expect.element(section.getByText("4 open")).toBeVisible();
    await expect(checkOff.called).resolves.toStrictEqual([
      {
        questId: FOX_QUEST.id,
        listId: TASKS.id,
        change: { kind: "check", id: FIRST_TASK.id, checkedOff: true },
      },
    ]);

    checkOff.answer({ kind: "saved" });
  });

  test("use_case_open_quest: a list section checks off recurring tasks in place, with their streaks", async () => {
    mockQuestOverview();
    const checkOff = holdAction(vi.mocked(changeListItemAction));
    await open(FOX_QUEST);

    await expect
      .element(page.getByRole(...named("heading", TODAY_HEADING)))
      .not.toBeInTheDocument();

    const section = page.getByRole(...named("region", TASKS.name));

    await expect.element(section.getByText(STRETCH_STREAK)).toBeVisible();

    const sketch = section.getByRole("listitem").filter({ hasText: SKETCH });
    await sketch.getByRole(...named("checkbox", LISTS_COPY.checkOff)).click();

    await expect
      .element(sketch.getByRole(...named("checkbox", LISTS_COPY.uncheck)))
      .toBeChecked();
    await expect.element(section.getByText("4 open")).toBeVisible();
    await expect(checkOff.called).resolves.toStrictEqual([
      {
        questId: FOX_QUEST.id,
        listId: TASKS.id,
        change: { kind: "check", id: SKETCH_ID, checkedOff: true },
      },
    ]);

    checkOff.answer({ kind: "saved" });
  });

  describe("use_case_open_quest: pinned list item dialogs", () => {
    const Adder = QUEST_OVERVIEW_COPY.adder;
    const TasksAdd = QUEST_OVERVIEW_COPY.addTo(TASKS.type, TASKS.name);
    const TasksEdit = LISTS_COPY.editListItem(TASKS.type);

    function tasks(): ReturnType<typeof page.getByRole> {
      return page.getByRole(...named("region", TASKS.name));
    }

    function opener(): ReturnType<typeof page.getByRole> {
      return tasks().getByRole(...named("button", TasksAdd));
    }

    function dialog(): ReturnType<typeof page.getByRole> {
      return page.getByRole(...named("dialog", TasksAdd));
    }

    function field(): ReturnType<typeof page.getByRole> {
      return dialog().getByRole(...named("textbox", Adder.text(TASKS.type)));
    }

    async function openEdit(): Promise<ReturnType<typeof page.getByRole>> {
      const actions = tasks()
        .getByRole("listitem")
        .filter({ hasText: FIRST_TASK.text })
        .getByRole(...named("button", LISTS_COPY.actions(TASKS.type)));
      await actions.click();
      await page.getByRole(...named("menuitem", TasksEdit)).click();
      return actions;
    }

    beforeEach(() => {
      mockQuestOverview();
      vi.mocked(changeListItemAction)
        .mockReset()
        .mockResolvedValue({ kind: "saved", undoVersion: TASKS.version + 1 });
    });

    test("opens on an empty field, adds the task, closes and offers Undo and Redo in its list", {
      tags: ["keyboard-focus", "feedback-recovery"],
    }, async () => {
      await open(FOX_QUEST);
      await opener().click();

      await expect.element(field()).toHaveFocus();
      await expect.element(field()).toHaveValue("");

      await field().fill("Read a chapter aloud");
      await userEvent.keyboard("{Enter}");

      expect(changeListItemAction).toHaveBeenLastCalledWith({
        questId: FOX_QUEST.id,
        listId: TASKS.id,
        change: { kind: "add", text: "Read a chapter aloud" },
      });
      await expect.element(dialog()).not.toBeInTheDocument();
      await expect.element(opener()).toHaveFocus();
      await expect
        .element(tasks().getByText(LISTS_COPY.savedChange))
        .toBeVisible();

      const redoVersion = TASKS.version + 2;
      vi.mocked(changeListItemAction).mockResolvedValueOnce({
        kind: "saved",
        redoVersion,
      });
      await tasks()
        .getByRole(...named("button", LISTS_COPY.undo))
        .click();

      expect(changeListItemAction).toHaveBeenLastCalledWith({
        questId: FOX_QUEST.id,
        listId: TASKS.id,
        change: { kind: "undo", version: TASKS.version + 1 },
      });

      await expect
        .element(tasks().getByText(LISTS_COPY.undoneChange))
        .toBeVisible();

      vi.mocked(changeListItemAction).mockResolvedValueOnce({
        kind: "saved",
        undoVersion: redoVersion + 1,
      });
      await tasks()
        .getByRole(...named("button", LISTS_COPY.redo))
        .click();

      expect(changeListItemAction).toHaveBeenLastCalledWith({
        questId: FOX_QUEST.id,
        listId: TASKS.id,
        change: { kind: "redo", version: redoVersion },
      });
      await expect
        .element(tasks().getByRole(...named("button", LISTS_COPY.undo)))
        .toBeVisible();
    });

    test("edits a pinned task in a dialog and returns focus to its menu", {
      tags: ["keyboard-focus"],
    }, async () => {
      await open(FOX_QUEST);
      const actions = await openEdit();
      const edit = page.getByRole(...named("dialog", TasksEdit));
      const text = edit.getByRole(...named("textbox", TasksEdit));

      await expect.element(text).toHaveValue(FIRST_TASK.text);
      await expect.element(text).toHaveFocus();

      await text.fill("Read a chapter aloud");
      await edit.getByRole(...named("button", LISTS_COPY.saveEdit)).click();

      await expect.element(edit).not.toBeInTheDocument();
      await expect.element(actions).toHaveFocus();
      expect(changeListItemAction).toHaveBeenLastCalledWith({
        questId: FOX_QUEST.id,
        listId: TASKS.id,
        change: {
          kind: "edit",
          id: FIRST_TASK.id,
          text: "Read a chapter aloud",
        },
      });
    });

    test("closes on Escape or Cancel, adding nothing, with focus back on Add", {
      tags: ["keyboard-focus"],
    }, async () => {
      await open(FOX_QUEST);
      await opener().click();
      await field().fill("Read a chapter aloud");
      await userEvent.keyboard("{Escape}");

      await expect.element(dialog()).not.toBeInTheDocument();
      await expect.element(opener()).toHaveFocus();

      await opener().click();

      await expect.element(field()).toHaveValue("");

      await dialog()
        .getByRole(...named("button", LISTS_COPY.cancel))
        .click();

      await expect.element(dialog()).not.toBeInTheDocument();
      await expect.element(opener()).toHaveFocus();
      expect(changeListItemAction).not.toHaveBeenCalled();
    });

    test("refuses an empty task, or one the list already has, keeping the text", {
      tags: ["feedback-recovery"],
    }, async () => {
      await open(FOX_QUEST);
      await opener().click();
      await dialog()
        .getByRole(...named("button", Adder.add))
        .click();

      await expect
        .element(dialog().getByText(LISTS_COPY.changeProblems["invalid-text"]))
        .toBeVisible();
      await expect.element(field()).toHaveFocus();

      await field().fill(DONE_TASK.text.toUpperCase());
      await userEvent.keyboard("{Enter}");

      await expect
        .element(dialog().getByText(Adder.already(DONE_TASK.text, true)))
        .toBeVisible();
      await expect.element(field()).toHaveValue(DONE_TASK.text.toUpperCase());
      await expect.element(field()).toHaveFocus();
      expect(changeListItemAction).not.toHaveBeenCalled();
    });

    test.for([
      {
        title: TasksAdd,
        fieldName: Adder.text(TASKS.type),
        pending: Adder.adding,
        submit: Adder.add,
        openDialog: async (): Promise<ReturnType<typeof page.getByRole>> => {
          const add = opener();
          await add.click();
          return add;
        },
      },
      {
        title: TasksEdit,
        fieldName: TasksEdit,
        pending: EDITABLE_LIST_COPY.saving,
        submit: LISTS_COPY.saveEdit,
        openDialog: openEdit,
      },
    ])(
      "$title keeps the draft through a refusal and offers Undo on retry",
      { tags: ["keyboard-focus", "feedback-recovery"] },
      async ({ title, fieldName, pending, submit, openDialog }) => {
        const save = holdAction(vi.mocked(changeListItemAction));
        await open(FOX_QUEST);
        const trigger = await openDialog();
        const modal = page.getByRole(...named("dialog", title));
        const text = modal.getByRole(...named("textbox", fieldName));
        const saveButton = modal.getByRole(...named("button", submit));
        const draft = "Read a chapter aloud";
        await text.fill(draft);
        await saveButton.click();
        await save.called;

        try {
          await expect
            .element(modal.getByRole("status"))
            .toHaveTextContent(pending);
          await expect
            .element(page.getByText(LISTS_COPY.savedChange))
            .not.toBeInTheDocument();
          await expect.element(text).toHaveAttribute("readonly");
          await expect.element(saveButton).toBeDisabled();
          await expect
            .element(modal.getByRole(...named("button", LISTS_COPY.cancel)))
            .toBeDisabled();
          await expect
            .element(modal.getByRole(...named("button", LISTS_COPY.close)))
            .toBeDisabled();

          await userEvent.keyboard("{Escape}");

          await expect.element(modal).toBeVisible();
        } finally {
          save.answer({ kind: "problem", text: LISTS_COPY.unavailable });
        }

        await expect
          .element(modal.getByRole("alert"))
          .toHaveTextContent(LISTS_COPY.unavailable);
        await expect
          .element(page.getByText(LISTS_COPY.unavailable, { exact: true }))
          .toHaveLength(1);
        await expect.element(text).toHaveValue(draft);
        await expect.element(text).toHaveFocus();
        await expect.element(text).not.toHaveAttribute("readonly");

        await saveButton.click();

        await expect.element(modal).not.toBeInTheDocument();
        await expect.element(trigger).toHaveFocus();
        await expect
          .element(tasks().getByText(LISTS_COPY.savedChange))
          .toBeVisible();
        await expect
          .element(tasks().getByRole(...named("button", LISTS_COPY.undo)))
          .toBeEnabled();
      },
    );

    test("adds a task that repeats with its cadence menu, and offers none for other lists", async () => {
      await open(FOX_QUEST);
      await opener().click();
      await dialog()
        .getByRole(...named("button", "Repeat: One-off"))
        .click();
      await page.getByRole(...named("menuitemradio", "Repeat weekly")).click();

      await expect
        .element(dialog().getByRole(...named("button", "Repeat: Weekly")))
        .toBeVisible();
      await expect.element(field()).toHaveFocus();

      await field().fill("Brush the fox");
      await userEvent.keyboard("{Enter}");

      expect(changeListItemAction).toHaveBeenLastCalledWith({
        questId: FOX_QUEST.id,
        listId: TASKS.id,
        change: { kind: "add", text: "Brush the fox", cadence: "weekly" },
      });

      const phrasesAdd = QUEST_OVERVIEW_COPY.addTo(PHRASES.type, PHRASES.name);
      await page
        .getByRole(...named("region", PHRASES.name))
        .getByRole(...named("button", phrasesAdd))
        .click();
      const phrases = page.getByRole(...named("dialog", phrasesAdd));

      await expect
        .element(
          phrases.getByRole(...named("textbox", Adder.text(PHRASES.type))),
        )
        .toHaveFocus();
      await expect
        .element(phrases.getByRole(...named("button", REPEAT_BUTTON)))
        .not.toBeInTheDocument();
    });
  });

  describe("use_case_pin_lists", () => {
    function pinned(): ReturnType<typeof page.getByRole> {
      return page.getByRole(...named("region", PINNED_SECTION));
    }

    function allLists(): ReturnType<typeof page.getByRole> {
      return page.getByRole(...named("region", ALL_LISTS_SECTION));
    }

    beforeEach(() => {
      mockChores();
    });

    test("pins a list from All lists at the end of Pinned, before the server replies", async () => {
      const pin = holdAction(vi.mocked(pinListAction));
      await open(FOX_QUEST);

      await expect.poll(pinnedNames).toStrictEqual([TASKS.name, PHRASES.name]);
      await expect
        .element(pinned().getByRole(...named("region", CHORES.name)))
        .not.toBeInTheDocument();

      await allLists()
        .getByRole(...named("button", QUEST_OVERVIEW_COPY.pin(CHORES.name)))
        .click();

      await expect(pin.called).resolves.toStrictEqual([
        FOX_QUEST.id,
        CHORES.id,
        true,
      ]);
      await expect
        .poll(pinnedNames)
        .toStrictEqual([TASKS.name, PHRASES.name, CHORES.name]);
      await expect
        .element(
          pinned()
            .getByRole(...named("region", CHORES.name))
            .getByText(CHORE.text),
        )
        .toBeVisible();
      await expect
        .element(
          allLists().getByRole(
            ...named("button", QUEST_OVERVIEW_COPY.unpin(CHORES.name)),
          ),
        )
        .toBeVisible();

      pin.answer({ ok: true });
    });

    test("unpins a list from its own pin and moves focus to its pin in All lists", {
      tags: ["keyboard-focus"],
    }, async () => {
      const pin = holdAction(vi.mocked(pinListAction));
      await open(FOX_QUEST);

      await pinned()
        .getByRole(...named("button", QUEST_OVERVIEW_COPY.unpin(PHRASES.name)))
        .click();

      await expect(pin.called).resolves.toStrictEqual([
        FOX_QUEST.id,
        PHRASES.id,
        false,
      ]);
      await expect.poll(pinnedNames).toStrictEqual([TASKS.name]);
      await expect
        .element(
          allLists().getByRole(
            ...named("button", QUEST_OVERVIEW_COPY.pin(PHRASES.name)),
          ),
        )
        .toHaveFocus();

      pin.answer({ ok: true });
    });

    test("puts Pinned back and says why when the server refuses a pin", {
      tags: ["feedback-recovery"],
    }, async () => {
      vi.mocked(pinListAction).mockResolvedValue({
        ok: false,
        message: LISTS_COPY.unavailable,
      });
      await open(FOX_QUEST);

      await allLists()
        .getByRole(...named("button", QUEST_OVERVIEW_COPY.unpin(TASKS.name)))
        .click();

      await expect
        .element(page.getByRole("alert"))
        .toHaveTextContent(LISTS_COPY.unavailable);
      await expect.poll(pinnedNames).toStrictEqual([TASKS.name, PHRASES.name]);
    });

    test("moves a pinned list with the arrow keys on its handle", {
      tags: ["keyboard-focus"],
    }, async () => {
      const place = holdAction(vi.mocked(placePinnedListAction));
      await open(FOX_QUEST);
      const handle = pinned().getByRole(
        ...named("button", REORDER_COPY.reorder(TASKS.name)),
      );
      await handle.click();

      await userEvent.keyboard("{ArrowDown}");

      await expect(place.called).resolves.toStrictEqual([
        FOX_QUEST.id,
        TASKS.id,
        undefined,
        undefined,
      ]);
      await expect.poll(pinnedNames).toStrictEqual([PHRASES.name, TASKS.name]);

      place.answer({ ok: true });

      await expect
        .element(page.getByText(REORDER_COPY.reordered))
        .toBeInTheDocument();
      await expect.element(handle).toHaveFocus();
    });

    test("side-by-side pinned scrolls keep their own heights", {
      tags: ["visual-pointer"],
    }, async () => {
      await open(FOX_QUEST);

      const [tasks, phrases] = await Promise.all([
        boxOf(pinned().getByRole(...named("region", TASKS.name))),
        boxOf(pinned().getByRole(...named("region", PHRASES.name))),
      ]);

      expect(tasks.top).toBe(phrases.top);
      expect(tasks.right).toBeLessThanOrEqual(phrases.left);
      expect(phrases.bottom).toBeLessThan(tasks.bottom);
    });

    test("drops a pinned scroll past the right edge to pair it with another", async () => {
      vi.mocked(readListPins).mockResolvedValue(
        [TASKS, PHRASES, CHORES].map(({ id }) => ({ id, row: null })),
      );
      const place = holdAction(vi.mocked(placePinnedListAction));
      await open(FOX_QUEST);

      const top = pinned().getByRole(...named("region", TASKS.name));
      const left = pinned().getByRole(...named("region", PHRASES.name));
      const right = pinned().getByRole(...named("region", CHORES.name));
      const before = await boxOf(left);
      const handle = pinned().getByRole(
        ...named("button", REORDER_COPY.reorder(CHORES.name)),
      );

      await userEvent.dragAndDrop(handle, left, {
        force: true,
        targetPosition: {
          x: before.width + before.width / 10,
          y: before.height / 2,
        },
      });

      await expect.poll(() => boxOfNow(left).top - boxOfNow(right).top).toBe(0);
      await expect(place.called).resolves.toStrictEqual([
        FOX_QUEST.id,
        CHORES.id,
        PHRASES.id,
        "right",
      ]);

      const [topBox, leftBox, rightBox] = await Promise.all([
        boxOf(top),
        boxOf(left),
        boxOf(right),
      ]);

      expect(topBox.left).toBe(leftBox.left);
      expect(topBox.right).toBe(rightBox.right);
      expect(topBox.bottom).toBeLessThanOrEqual(leftBox.top);
      expect(leftBox.top).toBe(rightBox.top);
      expect(leftBox.right).toBeLessThanOrEqual(rightBox.left);

      place.answer({ ok: true });
    });

    test("drops a pinned scroll just below the shorter scroll in a pair", {
      tags: ["visual-pointer"],
    }, async () => {
      vi.mocked(readListPins).mockResolvedValue([
        { id: CHORES.id, row: 0 },
        { id: TASKS.id, row: 1 },
        { id: PHRASES.id, row: 1 },
      ]);
      const place = holdAction(vi.mocked(placePinnedListAction));
      await open(FOX_QUEST);

      const shorter = pinned().getByRole(...named("region", PHRASES.name));
      const handle = pinned().getByRole(
        ...named("button", REORDER_COPY.reorder(CHORES.name)),
      );
      const edge = await boxOf(shorter);
      await userEvent.dragAndDrop(handle, shorter, {
        force: true,
        targetPosition: {
          x: edge.width / 2,
          y: edge.height + 2,
        },
      });

      await expect(place.called).resolves.toStrictEqual([
        FOX_QUEST.id,
        CHORES.id,
        PHRASES.id,
        "below",
      ]);
      await expect
        .poll(pinnedNames)
        .toStrictEqual([TASKS.name, PHRASES.name, CHORES.name]);

      place.answer({ ok: true });
    });

    test("chooses a full-width placement from a pinned scroll's handle", async () => {
      const place = holdAction(vi.mocked(placePinnedListAction));
      await open(FOX_QUEST);
      const handle = pinned().getByRole(
        ...named("button", REORDER_COPY.reorder(PHRASES.name)),
      );
      await handle.click();
      await pinned()
        .getByRole(...named("button", REORDER_COPY.place("above", TASKS.name)))
        .click();

      await expect(place.called).resolves.toStrictEqual([
        FOX_QUEST.id,
        PHRASES.id,
        TASKS.id,
        "above",
      ]);
      await expect.poll(pinnedNames).toStrictEqual([PHRASES.name, TASKS.name]);
      await expect.element(handle).toHaveFocus();

      place.answer({ ok: true });
    });

    test("says how to pin a list when none is pinned", async () => {
      vi.mocked(readListPins).mockResolvedValue([]);
      await open(FOX_QUEST);

      await expect
        .element(pinned().getByText(QUEST_OVERVIEW_COPY.pinned.none))
        .toBeVisible();
      await expect
        .element(
          allLists().getByRole(
            ...named("button", QUEST_OVERVIEW_COPY.pin(TASKS.name)),
          ),
        )
        .toBeVisible();
    });
  });

  describe("use_case_set_up_list: New list", () => {
    const dialogCopy = QUEST_OVERVIEW_COPY.newList;

    // The dialog, named New list on its first step and for the kind chosen
    // on its second.
    function dialog(): ReturnType<typeof page.getByRole> {
      return page.getByRole(...named("dialog", NEW_LIST_TITLE));
    }

    async function openNewList(quest: Quest): Promise<void> {
      await open(quest);
      await page
        .getByRole(...named("button", QUEST_OVERVIEW_COPY.allLists.newList))
        .click();
      await dialog().findElement();
    }

    // A kind's tile, named for the kind and then what it is for.
    function typeChoice(type: ListType): ReturnType<typeof page.getByRole> {
      return dialog().getByRole(...named("radio", newListKindName(type)));
    }

    // Chooses the kind on the first step, then goes on with Next.
    async function chooseKind(type: ListType): Promise<void> {
      await typeChoice(type).click();
      await dialog()
        .getByRole(...named("button", dialogCopy.next))
        .click();
    }

    // The step the dialog is on, as its step marks say.
    function currentStep(): string | undefined {
      const steps = dialog()
        .getByRole(...named("list", dialogCopy.steps))
        .getByRole("listitem")
        .elements();
      return steps.find((step) => step.getAttribute("aria-current") === "step")
        ?.textContent;
    }

    beforeEach(() => {
      mockQuestOverview();
      vi.mocked(replace).mockReset();
    });

    test("makes a list of the chosen kind and says so under All lists", async () => {
      vi.mocked(saveListAction).mockReset().mockResolvedValue({ saved: true });
      await openNewList(FOX_QUEST);

      await expect
        .element(page.getByRole(...named("dialog", dialogCopy.title)))
        .toBeVisible();
      await expect.poll(currentStep).toContain(dialogCopy.kind);
      await expect.element(typeChoice("task")).toBeChecked();

      await chooseKind("tally");

      await expect
        .element(
          page.getByRole(...named("dialog", dialogCopy.titleOf("tally"))),
        )
        .toBeVisible();
      await expect.poll(currentStep).toContain(dialogCopy.details);

      const name = dialog().getByRole(
        ...named("textbox", LISTS_COPY.fields.name),
      );

      await expect.element(name).toHaveFocus();

      await name.fill("Words");
      await dialog()
        .getByRole(...named("button", dialogCopy.create))
        .click();
      const form = vi.mocked(saveListAction).mock.lastCall?.[1];

      expect(form?.get("questId")).toBe(FOX_QUEST.id);
      expect(form?.get("name")).toBe("Words");
      expect(form?.get("type")).toBe("tally");
      expect(changeListItemAction).not.toHaveBeenCalled();
      await expect.element(dialog()).not.toBeInTheDocument();
      await expect
        .element(
          page
            .getByRole(...named("region", ALL_LISTS_SECTION))
            .getByText(QUEST_OVERVIEW_COPY.allLists.made("Words")),
        )
        .toBeVisible();
    });

    test("returns to the list types on Back with the chosen type still selected", {
      tags: ["navigation-context"],
    }, async () => {
      await openNewList(FOX_QUEST);
      await chooseKind("plain");
      await dialog()
        .getByRole(...named("button", dialogCopy.back))
        .click();

      await expect.poll(currentStep).toContain(dialogCopy.kind);
      await expect.element(typeChoice("plain")).toBeChecked();
      await expect.element(typeChoice("plain")).toHaveFocus();
    });

    test("a refused name keeps the dialog open with the reason", {
      tags: ["feedback-recovery"],
    }, async () => {
      vi.mocked(saveListAction)
        .mockReset()
        .mockResolvedValue({ error: LISTS_COPY.unavailable });
      await openNewList(FOX_QUEST);
      await chooseKind("task");
      await dialog()
        .getByRole(...named("textbox", LISTS_COPY.fields.name))
        .fill("Reading");
      await dialog()
        .getByRole(...named("button", dialogCopy.create))
        .click();

      await expect
        .element(dialog().getByRole("alert"))
        .toHaveTextContent(LISTS_COPY.unavailable);
      await expect
        .element(
          dialog().getByRole(...named("textbox", LISTS_COPY.fields.name)),
        )
        .toHaveValue("Reading");
    });

    test("opens Zotero setup for a Zotero Collection list only for the quest owner", {
      tags: ["discoverability"],
    }, async () => {
      await openNewList(FOX_QUEST);
      await chooseKind("zotero-collection");

      expect(replace).toHaveBeenCalledWith(
        `/quests/${FOX_QUEST.id}?section=zotero`,
        { scroll: false },
      );
      await expect
        .element(
          page.getByRole(
            ...named("dialog", dialogCopy.titleOf("zotero-collection")),
          ),
        )
        .toBeVisible();
      await expect
        .element(dialog().getByText(dialogCopy.loadingZotero))
        .toBeVisible();
    });

    test("a quest member can choose Essay in New list", {
      tags: ["discoverability"],
    }, async () => {
      await openNewList({
        ...FOX_QUEST,
        sharing: { kind: "joined", owner: "Rowan Owner" },
      });

      await expect
        .element(dialog().getByRole("radio"))
        .toHaveLength(ITEM_LIST_TYPE.options.length + 1);
      await expect.element(typeChoice("essay")).toBeVisible();
      await expect
        .element(typeChoice("zotero-collection"))
        .not.toBeInTheDocument();
    });

    test("opens the setup dialog on return from Zotero and leaves it on close", {
      tags: ["navigation-context"],
    }, async () => {
      await open(FOX_QUEST, "zotero");

      await expect
        .element(
          page.getByRole(
            ...named("dialog", dialogCopy.titleOf("zotero-collection")),
          ),
        )
        .toBeVisible();
      await expect.poll(currentStep).toContain(dialogCopy.details);
      await expect
        .element(
          dialog().getByRole(...named("button", ZOTERO_COPY.setup.connect)),
        )
        .toBeVisible();

      await dialog()
        .getByRole(...named("button", dialogCopy.close))
        .click();

      expect(replace).toHaveBeenCalledWith(`/quests/${FOX_QUEST.id}`, {
        scroll: false,
      });
    });
  });

  describe("use_case_perform_rite", () => {
    function riteDialog(): ReturnType<typeof page.getByRole> {
      return page.getByRole(
        ...named("dialog", QUEST_OVERVIEW_COPY.performRite),
      );
    }

    async function openRiteDialog(): Promise<void> {
      mockQuestOverview();
      await open(FOX_QUEST);
      await page
        .getByRole(
          ...named("button", QUEST_OVERVIEW_COPY.performRiteOn(TASKS.name)),
        )
        .click();
      await riteDialog().findElement();
    }

    // Holds the next performance's start unanswered until the returned
    // function answers it, with why the server refused it, if it did.
    type StartAnswer = Awaited<ReturnType<typeof startPerformanceAction>>;
    function holdStart(): (problem?: StartAnswer) => void {
      let answer: (problem: StartAnswer) => void = () => undefined;
      vi.mocked(startPerformanceAction)
        .mockReset()
        .mockImplementationOnce(
          () =>
            new Promise<StartAnswer>((resolve) => {
              answer = resolve;
            }),
        );
      return (problem?: StartAnswer): void => {
        answer(problem);
      };
    }

    function composer(): ReturnType<typeof page.getByRole> {
      return page.getByRole(...named("textbox", PERFORMANCE_COPY.message));
    }

    test("reopens the dialog with its rite and says why when the server refuses it", {
      tags: ["feedback-recovery"],
    }, async () => {
      const answer = holdStart();
      await openRiteDialog();
      const dialog = riteDialog();
      await dialog.getByRole(...named("radio", BRAINSTORM_CHOICE)).click();
      await dialog
        .getByRole(...named("button", PERFORMANCE_COPY.start))
        .click();

      await expect.element(dialog).not.toBeInTheDocument();

      answer(PERFORMANCE_COPY.unavailable);

      await expect.element(composer()).not.toBeInTheDocument();
      await expect
        .element(dialog.getByRole("alert"))
        .toHaveTextContent(PERFORMANCE_COPY.unavailable);
      await expect
        .element(dialog.getByRole(...named("radio", BRAINSTORM_CHOICE)))
        .toBeChecked();

      await dialog
        .getByRole(...named("button", QUEST_OVERVIEW_COPY.rite.cancel))
        .click();

      await expect.element(dialog).not.toBeInTheDocument();
      expect(startPerformanceAction).toHaveBeenCalledTimes(1);
    });
  });

  test("use_case_quest_panel", { tags: ["discoverability"] }, async () => {
    await open(FOX_QUEST);

    await expect
      .element(page.getByRole(...named("link", MEMBERS_LINK)))
      .toHaveTextContent(
        `${QUEST_MEMBERS_COPY.heading} ${QUEST_OVERVIEW_COPY.membersHint(1)}`,
      );

    const status = page.getByRole(
      ...named("region", QUEST_OVERVIEW_COPY.status),
    );

    await expect
      .element(status.getByRole(...named("button", QUEST_STATUS_COPY.complete)))
      .toBeVisible();
    await expect
      .element(status.getByRole(...named("button", QUEST_STATUS_COPY.abandon)))
      .toBeVisible();
  });

  test("use_case_quest_panel: the Quest, Fight and Timer tabs", {
    tags: ["discoverability"],
  }, async () => {
    await open(FOX_QUEST);
    const panel = questPanel.dialog();
    const quest = questPanel.tab(QUEST_SIDEBAR_COPY.tabNames.quest);

    await expect.element(quest).toHaveAttribute("aria-selected", "true");
    await expect
      .element(questPanel.tab(QUEST_SIDEBAR_COPY.tabNames.essay))
      .not.toBeInTheDocument();
    await expect
      .element(panel.getByText(FIGHTS_COPY.emptyQuestFight))
      .not.toBeVisible();

    await questPanel.tab(QUEST_SIDEBAR_COPY.tabNames.fight).click();

    await expect
      .element(panel.getByText(FIGHTS_COPY.emptyQuestFight))
      .toBeVisible();
    await expect
      .element(panel.getByRole(...named("link", MEMBERS_LINK)))
      .not.toBeInTheDocument();

    await questPanel.tab(QUEST_SIDEBAR_COPY.tabNames.timer).click();

    await expect
      .element(panel.getByRole(...named("button", TIMER_COPY.start)))
      .toBeVisible();
  });

  test("use_case_quest_panel: a fight's link opens the panel on its Fight tab", {
    tags: ["navigation-context"],
  }, async () => {
    await setViewport(NARROWEST_VIEWPORT);
    await open(FOX_QUEST, undefined, "fight");

    await expect
      .element(questPanel.tab(QUEST_SIDEBAR_COPY.tabNames.fight))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(questPanel.dialog().getByText(FIGHTS_COPY.emptyQuestFight))
      .toBeVisible();
  });

  test("use_case_essay_tools", { tags: ["navigation-context"] }, async () => {
    await setViewport(NARROWEST_VIEWPORT);
    vi.mocked(readLists).mockResolvedValue([{ ...LIST, type: "essay" }]);
    vi.mocked(readEssayOutline).mockResolvedValue({
      nodes: [],
      lastEdited: undefined,
    });
    const { today } = HISTORY;
    vi.mocked(readEssayTools).mockResolvedValue({
      id: LIST.id,
      title: LIST.name,
      today,
      count: 340,
      days: [{ date: today, total: 140 }],
      wordsToExperience: 60,
    });
    await open(FOX_QUEST, LIST.id);
    const panel = questPanel.dialog();
    const essay = questPanel.tab(QUEST_SIDEBAR_COPY.tabNames.essay);
    const timer = questPanel.tab(QUEST_SIDEBAR_COPY.tabNames.timer);
    const quest = questPanel.tab(QUEST_SIDEBAR_COPY.tabNames.quest);
    await questPanel.open();

    await expect.element(essay).toHaveAttribute("aria-selected", "true");
    await expect.element(panel.getByText("340 words")).toBeVisible();
    await expect
      .element(panel.getByText("+140 today · 60 words to the next experience"))
      .toBeVisible();
    await expect
      .element(
        panel
          .getByRole(...named("table", ESSAY_COPY.dayTotals))
          .getByRole(...named("cell", "+140")),
      )
      .toBeVisible();
    await expect
      .element(panel.getByRole(...named("link", ESSAY_COPY.export)))
      .toHaveAttribute(
        "href",
        essayExportPath({ questId: FOX_QUEST.id, essayId: LIST.id }),
      );

    await timer.click();

    await expect
      .element(panel.getByRole(...named("button", TIMER_COPY.start)))
      .toBeVisible();

    await quest.click();

    await expect
      .element(panel.getByRole(...named("link", MEMBERS_LINK)))
      .toBeVisible();
    await expect
      .element(panel.getByRole(...named("button", QUEST_STATUS_COPY.complete)))
      .not.toBeInTheDocument();

    await questPanel.closeButton().click();
    await questPanel.open();

    await expect.element(quest).toHaveAttribute("aria-selected", "true");

    await setViewport(LAPTOP_VIEWPORT);

    await expect.element(quest).toBeVisible();
  });

  test("use_case_quest_panel on Life has no status controls", {
    tags: ["discoverability"],
  }, async () => {
    await open({ ...FOX_QUEST, life: true });

    await expect
      .element(page.getByRole(...named("link", MEMBERS_LINK)))
      .toBeVisible();
    await expect
      .element(page.getByRole(...named("region", QUEST_OVERVIEW_COPY.status)))
      .not.toBeInTheDocument();
  });

  test("use_case_tailored_quest_overviews", {
    tags: ["discoverability"],
  }, async () => {
    await open({ ...FOX_QUEST, name: "Morning", status: "completed" });

    await expect
      .element(page.getByRole(...named("button", "Start Day")))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole(...named("button", QUEST_STATUS_COPY.restore)))
      .toBeVisible();
  });

  test("use_case_tasks_panel", { tags: ["discoverability"] }, async () => {
    await open(FOX_QUEST, LIST.id);

    await expect
      .element(page.getByRole(...named("heading", "Bench")))
      .toBeVisible();
    await expect
      .element(
        page.getByRole(...named("searchbox", "Search or add a task to Bench")),
      )
      .toBeVisible();
  });

  describe("use_case_timer_quest_panel", () => {
    beforeEach(async () => {
      // The side panel slide tests cover motion with real pointer input.
      await reduceMotion();
      applyTheme("parchment", "dark");
    });

    afterEach(async () => {
      await reduceMotion(false);
    });

    const panel = questPanel.dialog();
    const expand = questPanel.trigger();
    const timerTab = questPanel.tab(QUEST_SIDEBAR_COPY.tabNames.timer);
    const start = panel.getByRole(...named("button", TIMER_COPY.start));
    const composer = page.getByRole(
      ...named("textbox", PERFORMANCE_COPY.message),
    );
    const countdown = panel.getByRole(
      ...named("timer", TIMER_COPY.remainingLabel),
    );

    test("keeps the Timer schedule and active performance when the dock closes and reopens by keyboard", {
      tags: ["keyboard-focus"],
    }, async ({ onTestFinished }) => {
      vi.mocked(listPerformances).mockResolvedValue([PERFORMANCE]);
      await open(FOX_QUEST);

      await expect.element(composer).toBeVisible();

      await timerTab.click();
      await chooseOption(
        panel.getByLabelText(TIMER_COPY.workLabel),
        "25 minutes",
      );
      await chooseOption(
        panel.getByLabelText(TIMER_COPY.breakLabel),
        TIMER_COPY.minutes(CHOSEN_BREAK_MINUTES),
      );

      const startedAt = Date.now();
      const clock = vi.spyOn(Date, "now").mockReturnValue(startedAt);
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      onTestFinished(() => {
        vi.useRealTimers();
        clock.mockRestore();
      });
      start.element().focus();
      await userEvent.keyboard("{Enter}");

      await expect.element(countdown).toHaveTextContent("25:00");

      const dialog = panel.element();
      questPanel.closeButton().element().focus();
      await userEvent.keyboard("{Enter}");

      await expect.element(dialog).not.toBeVisible();
      await expect.element(expand).toHaveFocus();
      expect(expand.element()).toHaveAttribute("aria-expanded", "false");
      await expect.element(composer).toBeVisible();

      clock.mockReturnValue(startedAt + ONE_SECOND_MS);
      await vi.advanceTimersByTimeAsync(ONE_SECOND_MS);
      await userEvent.keyboard("{Enter}");

      await expect.element(countdown).toHaveTextContent("24:59");
      await expect
        .element(
          panel.getByText(
            TIMER_COPY.nextWithMinutes(
              TIMER_COPY.next("break"),
              CHOSEN_BREAK_MINUTES,
            ),
          ),
        )
        .toBeVisible();
      await expect.element(composer).toBeVisible();
    });

    test("starts by pointer in the 320 px drawer without an active performance", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(NARROWEST_VIEWPORT);
      await open(FOX_QUEST);

      expect(composer.elements()).toHaveLength(0);

      await questPanel.open();
      await timerTab.click();
      await start.click();

      await expect
        .element(panel.getByRole(...named("heading", TIMER_COPY.phase("work"))))
        .toBeVisible();
      await expect.element(countdown).toBeVisible();

      const nextBreak = panel.getByText(
        TIMER_COPY.nextWithMinutes(TIMER_COPY.next("break"), 10),
      );
      const nextPhase = await boxOf(nextBreak);
      const reset = boxOfNow(
        panel.getByRole(...named("button", TIMER_COPY.startAgain)),
      );

      expect(nextPhase.bottom).toBeLessThanOrEqual(reset.top);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        NARROWEST_VIEWPORT.width,
      );

      await questPanel.tab(QUEST_SIDEBAR_COPY.tabNames.quest).click();
      await panel.getByRole(...named("button", TIME_LEFT)).click();

      await expect.element(timerTab).toHaveAttribute("aria-selected", "true");
    });
  });
});
