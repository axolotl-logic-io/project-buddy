import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import QuestLayout from "@/app/(stream)/(site)/(workspace)/quests/[questId]/(overview)/layout.tsx";
import { QuestContent } from "@/app/(stream)/(site)/(workspace)/quests/[questId]/(overview)/quest-page.tsx";
import { readEssayOutline } from "@/essays/essay-store.ts";
import { readEssayTools } from "@/essays/essay-word-store.ts";
import { essayExportPath } from "@/essays/paragraph.ts";
import { ITEM_LIST_TYPE, LIST_ID, type ListType } from "@/lists/list.ts";
import { saveListAction } from "@/lists/list-actions.ts";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import {
  type ListItem,
  readListItemsNow,
  readNextTasks,
} from "@/lists/list-item-store.ts";
import { listPath } from "@/lists/list-path.ts";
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
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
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
import { matching } from "../../../../../support/matchers.mts";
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
import { named } from "../../../../../support/stable/named.ts";
import {
  SIGNED_IN_USER,
  signInAs,
} from "../../../../auth/current-user-test-kit.ts";
import { replace } from "../../../../components/router-test-kit.ts";
import { PERFORMANCE } from "../../../../performances/performance-test-kit.tsx";
import {
  DONE_TASK,
  FOURTH_TASK,
  mockQuestOverview,
  NEXT_TASK,
  OWN_RITE,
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

// The rite dialog's choices, named for the rite and then its first message.
const OWN_RITE_CHOICE = new RegExp(`^${OWN_RITE.name}`, "u");
const BRAINSTORM_CHOICE = /^Brainstorm/u;
const UUID =
  /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/u;

describe("quest Overview", () => {
  beforeEach(async () => {
    await setViewport(LAPTOP_VIEWPORT);
    signInAs(SIGNED_IN_USER);
    vi.mocked(readLists).mockResolvedValue([LIST]);
    vi.mocked(readListPins).mockResolvedValue([LIST.id]);
    vi.mocked(listQuestPeople).mockResolvedValue(undefined);
    vi.mocked(listPerformances).mockResolvedValue([]);
    vi.mocked(readTaskHistoryNow).mockResolvedValue(HISTORY);
    vi.mocked(readNextTasks).mockResolvedValue([]);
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

  test("use_case_open_quest: a pinned list checks off its next task and folds it under done", async () => {
    mockQuestOverview();
    const checkOff = holdAction(vi.mocked(changeListItemAction));
    await open(FOX_QUEST);
    const section = page.getByRole(...named("region", TASKS.name));
    const openTasks = section.getByRole(...named("list", TASKS.name));
    const done = section.getByRole(
      ...named("button", QUEST_OVERVIEW_COPY.pinned.done(1)),
    );

    await expect.element(section.getByText("5 open")).toBeVisible();
    await expect
      .element(
        section
          .getByRole("listitem")
          .filter({ hasText: NEXT_TASK.text })
          .getByRole(...named("img", QUEST_SIDEBAR_COPY.nextTask)),
      )
      .toBeVisible();
    await expect.element(openTasks.getByText(FOURTH_TASK.text)).toBeVisible();
    await expect.element(section.getByText(DONE_TASK.text)).not.toBeVisible();
    await expect.element(done).toHaveAttribute("aria-expanded", "false");
    await expect
      .element(section.getByRole(...named("link", TASKS.name)))
      .toHaveAttribute("href", `/quests/${FOX_QUEST.id}?section=${TASKS.id}`);

    await done.click();

    await expect.element(done).toHaveAttribute("aria-expanded", "true");
    await expect
      .element(
        section
          .getByRole(...named("list", LISTS_COPY.done))
          .getByText(DONE_TASK.text),
      )
      .toBeVisible();

    await section
      .getByRole("listitem")
      .filter({ hasText: NEXT_TASK.text })
      .getByRole(...named("checkbox", LISTS_COPY.checkOff))
      .click();

    // Until the saved check-off comes back with the page.
    await expect
      .element(openTasks.getByText(NEXT_TASK.text))
      .not.toBeInTheDocument();
    await expect
      .element(
        section
          .getByRole(...named("list", LISTS_COPY.done))
          .getByText(NEXT_TASK.text),
      )
      .toBeVisible();
    await expect.element(openTasks.getByText(FOURTH_TASK.text)).toBeVisible();
    await expect.element(section.getByText("4 open")).toBeVisible();
    await expect(checkOff.called).resolves.toStrictEqual([
      {
        questId: FOX_QUEST.id,
        listId: TASKS.id,
        change: { kind: "check", id: NEXT_TASK.id, checkedOff: true },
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

  describe("use_case_open_quest: the add box", () => {
    const AddBox = QUEST_OVERVIEW_COPY.addBox;

    function addBox(): ReturnType<typeof page.getByRole> {
      return page.getByRole(...named("form", AddBox.label));
    }

    beforeEach(() => {
      mockQuestOverview();
      vi.mocked(changeListItemAction)
        .mockReset()
        .mockResolvedValue({ kind: "saved" });
    });

    test("keeps the add box's cadence across task lists and hides it on other lists", {
      tags: ["discoverability"],
    }, async () => {
      const chores: List = {
        ...LIST,
        id: LIST_ID.parse(crypto.randomUUID()),
        position: 2,
        name: "Chores",
      };
      vi.mocked(readLists).mockResolvedValue([TASKS, PHRASES, chores]);
      await open(FOX_QUEST);
      const box = addBox();
      await box.getByRole(...named("button", "Repeat: One-off")).click();
      await box.getByRole(...named("menuitemradio", "Repeat monthly")).click();
      const monthly = box.getByRole(...named("button", "Repeat: Monthly"));

      await box.getByRole(...named("radio", PHRASES.name)).click();

      await expect.element(monthly).not.toBeInTheDocument();

      await box.getByRole(...named("radio", chores.name)).click();

      await expect.element(monthly).toBeVisible();

      const field = box.getByRole(
        ...named("searchbox", LIST_PAGE_COPY.searchIn("task", chores.name)),
      );
      await field.fill("Pay rent");
      await userEvent.keyboard("{Enter}");

      expect(changeListItemAction).toHaveBeenLastCalledWith({
        questId: FOX_QUEST.id,
        listId: chores.id,
        change: { kind: "add", text: "Pay rent", cadence: "monthly" },
      });
      await expect.element(monthly).toBeVisible();
    });

    test("adds to the first task list and stays ready for the next", async () => {
      await open(FOX_QUEST);
      const field = addBox().getByRole(
        ...named("searchbox", LIST_PAGE_COPY.searchIn("task", TASKS.name)),
      );

      await expect
        .element(addBox().getByRole(...named("radio", TASKS.name)))
        .toBeChecked();

      await field.fill("Order the textbook");
      await userEvent.keyboard("{Enter}");

      expect(changeListItemAction).toHaveBeenLastCalledWith({
        questId: FOX_QUEST.id,
        listId: TASKS.id,
        change: { kind: "add", text: "Order the textbook" },
      });
      await expect.element(field).toHaveValue("");
      await expect.element(field).toHaveFocus();
      await expect
        .element(
          addBox().getByText(AddBox.added("Order the textbook", TASKS.name)),
        )
        .toBeVisible();
    });

    test("adds to the list chosen under it", async () => {
      await open(FOX_QUEST);
      await addBox()
        .getByRole(...named("radio", PHRASES.name))
        .click();
      const field = addBox().getByRole(
        ...named(
          "searchbox",
          LIST_PAGE_COPY.searchIn("quick-note", PHRASES.name),
        ),
      );

      await expect.element(field).toHaveFocus();
      await expect
        .element(page.getByRole(...named("region", PHRASES.name)))
        .toHaveAttribute("data-target", "true");

      await field.fill("¿Dónde está la estación?");
      await userEvent.keyboard("{Enter}");

      expect(changeListItemAction).toHaveBeenLastCalledWith({
        questId: FOX_QUEST.id,
        listId: PHRASES.id,
        change: { kind: "add", text: "¿Dónde está la estación?" },
      });
    });

    test("searches every pinned list as it is typed in, and Escape clears it", async () => {
      await open(FOX_QUEST);
      const field = addBox().getByRole(
        ...named("searchbox", LIST_PAGE_COPY.searchIn("task", TASKS.name)),
      );

      await expect
        .element(addBox().getByText(LIST_PAGE_COPY.hint("task")))
        .toBeVisible();

      const tasks = page.getByRole(...named("region", TASKS.name));
      const phrases = page.getByRole(...named("region", PHRASES.name));
      await field.fill("SUBTITLES");

      await expect
        .element(
          tasks.getByRole("listitem").filter({ hasText: FOURTH_TASK.text }),
        )
        .toBeVisible();
      await expect
        .element(tasks.getByText("subtitles", { exact: true }))
        .toHaveClass("editable-match");
      await expect
        .element(tasks.getByText(NEXT_TASK.text))
        .not.toBeInTheDocument();
      await expect
        .element(
          phrases.getByText(LIST_PAGE_COPY.noMatch("quick-note", "SUBTITLES")),
        )
        .toBeVisible();
      await expect
        .element(
          addBox().getByText(LIST_PAGE_COPY.matches("task", 1, "SUBTITLES")),
        )
        .toBeVisible();

      await userEvent.keyboard("{Escape}");

      await expect.element(field).toHaveValue("");
      await expect.element(tasks.getByText(NEXT_TASK.text)).toBeVisible();
      await expect.element(tasks.getByText(FOURTH_TASK.text)).toBeVisible();
    });

    test("narrows All lists to the lists that hold the search, pinned or not, with a link to each match", async () => {
      mockChores();
      await open(FOX_QUEST);
      const allLists = page.getByRole(...named("region", ALL_LISTS_SECTION));
      const field = addBox().getByRole(
        ...named("searchbox", LIST_PAGE_COPY.searchIn("task", TASKS.name)),
      );

      await expect
        .element(allLists.getByRole(...named("link", PHRASES.name)))
        .toBeVisible();

      await field.fill("subtitles");

      await expect
        .element(allLists.getByRole(...named("link", PHRASES.name)))
        .not.toBeInTheDocument();
      await expect
        .element(
          allLists
            .getByRole("row")
            .filter({ hasText: CHORES.name })
            .getByText(QUEST_OVERVIEW_COPY.allLists.matches(1)),
        )
        .toBeVisible();
      await expect
        .element(
          allLists
            .getByRole(
              ...named(
                "list",
                QUEST_OVERVIEW_COPY.allLists.matchesIn(CHORES.name),
              ),
            )
            .getByRole(...named("link", CHORE.text)),
        )
        .toHaveAttribute(
          "href",
          listPath({
            questId: FOX_QUEST.id,
            listId: CHORES.id,
            itemId: CHORE.id,
          }),
        );
      await expect
        .element(
          allLists
            .getByRole(
              ...named(
                "list",
                QUEST_OVERVIEW_COPY.allLists.matchesIn(TASKS.name),
              ),
            )
            .getByRole(...named("link", FOURTH_TASK.text)),
        )
        .toBeVisible();
      await expect
        .element(
          addBox().getByText(LIST_PAGE_COPY.matches("task", 2, "subtitles")),
        )
        .toBeVisible();

      await field.fill("nowhere at all");

      await expect
        .element(
          allLists.getByText(
            QUEST_OVERVIEW_COPY.allLists.noMatch("nowhere at all"),
          ),
        )
        .toBeVisible();
    });

    test("won't add a task its list already has", async () => {
      await open(FOX_QUEST);
      const field = addBox().getByRole(
        ...named("searchbox", LIST_PAGE_COPY.searchIn("task", TASKS.name)),
      );
      await field.fill(DONE_TASK.text.toUpperCase());

      await expect
        .element(
          addBox().getByText(LIST_PAGE_COPY.already(DONE_TASK.text, true)),
        )
        .toBeVisible();

      await userEvent.keyboard("{Enter}");

      expect(changeListItemAction).not.toHaveBeenCalled();
      await expect.element(field).toHaveValue(DONE_TASK.text.toUpperCase());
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
      ]);
      await expect.poll(pinnedNames).toStrictEqual([PHRASES.name, TASKS.name]);

      place.answer({ ok: true });

      await expect
        .element(page.getByText(REORDER_COPY.reordered))
        .toBeInTheDocument();
      await expect.element(handle).toHaveFocus();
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
        .getByRole(...named("form", QUEST_OVERVIEW_COPY.addBox.label))
        .getByRole(...named("button", QUEST_OVERVIEW_COPY.addBox.newList))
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

    test("makes a list of the chosen kind, and the add box moves to it", async () => {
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
        .element(page.getByText(QUEST_OVERVIEW_COPY.addBox.made("Words")))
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

  test("use_case_open_quest: a list section's Add opens an editor under its items", async () => {
    mockQuestOverview();
    vi.mocked(changeListItemAction)
      .mockReset()
      .mockResolvedValue({ kind: "saved" });
    await open(FOX_QUEST);
    const section = page.getByRole(...named("region", TASKS.name));
    const label = QUEST_OVERVIEW_COPY.addTo("task", TASKS.name);
    const opener = section.getByRole(...named("button", label));
    await opener.click();
    const field = section.getByRole(...named("textbox", label));

    await expect.element(field).toHaveFocus();

    await field.fill("Read a chapter aloud");
    await userEvent.keyboard("{Enter}");

    expect(changeListItemAction).toHaveBeenLastCalledWith({
      questId: FOX_QUEST.id,
      listId: TASKS.id,
      change: { kind: "add", text: "Read a chapter aloud" },
    });
    await expect.element(field).toHaveValue("");
    await expect.element(field).toHaveFocus();

    await userEvent.keyboard("{Escape}");

    await expect.element(field).not.toBeInTheDocument();
    await expect.element(opener).toHaveFocus();
  });

  test("use_case_open_quest: a task list's editor adds tasks that repeat with its cadence menu", async () => {
    mockQuestOverview();
    vi.mocked(changeListItemAction)
      .mockReset()
      .mockResolvedValue({ kind: "saved" });
    await open(FOX_QUEST);
    const section = page.getByRole(...named("region", TASKS.name));
    const label = QUEST_OVERVIEW_COPY.addTo("task", TASKS.name);
    await section.getByRole(...named("button", label)).click();
    const field = section.getByRole(...named("textbox", label));

    await section.getByRole(...named("button", "Repeat: One-off")).click();
    await page.getByRole(...named("menuitemradio", "Repeat weekly")).click();
    const weekly = section.getByRole(...named("button", "Repeat: Weekly"));

    await expect.element(weekly).toBeVisible();
    await expect.element(field).toHaveFocus();

    await field.fill("Brush the fox");
    await userEvent.keyboard("{Enter}");

    expect(changeListItemAction).toHaveBeenLastCalledWith({
      questId: FOX_QUEST.id,
      listId: TASKS.id,
      change: { kind: "add", text: "Brush the fox", cadence: "weekly" },
    });
    await expect.element(field).toHaveValue("");
    await expect.element(weekly).toBeVisible();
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

    test("performs the chosen rite on the section's list, showing it before the server replies", async () => {
      const answer = holdStart();
      await openRiteDialog();
      const dialog = riteDialog();

      await expect
        .element(dialog.getByText(QUEST_OVERVIEW_COPY.rite.on(TASKS.name)))
        .toBeVisible();
      await expect
        .element(
          dialog
            .getByRole(...named("group", QUEST_OVERVIEW_COPY.rite.own))
            .getByRole(...named("radio", OWN_RITE_CHOICE)),
        )
        .toBeVisible();

      await dialog.getByRole(...named("radio", BRAINSTORM_CHOICE)).click();
      await dialog
        .getByRole(...named("button", PERFORMANCE_COPY.start))
        .click();

      expect(startPerformanceAction).toHaveBeenLastCalledWith({
        id: matching.stringMatching(UUID),
        questId: FOX_QUEST.id,
        riteId: "brainstorm",
        listId: TASKS.id,
      });
      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(composer()).toBeVisible();
      await expect
        .element(
          page.getByRole(...named("heading", "Brainstorm", { level: 2 })),
        )
        .toHaveFocus();

      answer();

      await expect.element(composer()).toBeVisible();
    });

    test("takes the performance away, reopens the dialog with its rite and says why when the server refuses it", {
      tags: ["feedback-recovery"],
    }, async () => {
      const answer = holdStart();
      await openRiteDialog();
      const dialog = riteDialog();
      await dialog.getByRole(...named("radio", BRAINSTORM_CHOICE)).click();
      await dialog
        .getByRole(...named("button", PERFORMANCE_COPY.start))
        .click();

      await expect.element(composer()).toBeVisible();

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
      await panel.getByLabelText(TIMER_COPY.workLabel).selectOptions("25");
      await panel
        .getByLabelText(TIMER_COPY.breakLabel)
        .selectOptions(String(CHOSEN_BREAK_MINUTES));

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
