// "use_case_view_quests", "use_case_life" and "use_case_find_quest" in
// use-cases/quests.md: Quests' browse views, search and task check-off.

import type { JSX } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import QuestListLayout from "@/app/(stream)/(site)/(workspace)/quests/(list)/layout.tsx";
import { changeQuestStatusAction } from "@/app/(stream)/(site)/(workspace)/quests/status-actions.ts";
import { QuestFinder } from "@/components/quest-finder.tsx";
import { LIST_ID } from "@/lists/list.ts";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import type { FinderQuest } from "@/quests/quest-finder-entries.ts";
import type { Quest } from "@/quests/store.ts";
import type { FoundTask } from "@/tasks/task-search-store.ts";
import { THEME_MODES } from "@/themes/themes.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_STATUS_COPY } from "@/ui/copy/quest-status.ts";
import { QUEST_FINDER_COPY } from "@/ui/copy/quests.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import {
  boxOfNow,
  NARROWEST_VIEWPORT,
  PHONE_VIEWPORT,
  settled,
  setViewport,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import { FOX_QUEST } from "../app/(workspace)/page-fixtures.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";
import {
  measureTargets,
  pageScrollWidth,
  smallTargets,
} from "../touch-targets-test-kit.ts";

vi.mock(import("next/navigation"), () => import("./router-test-kit.ts"));

const QUEST_RESULTS = /^Quests /u;
const TAB_TARGET_PX = 24;
const OPEN_TASK_COUNT = 3;

// A quest as Quests lists it, active a day ago.
function row(
  quest: Partial<Quest> = {},
  more: Partial<FinderQuest> = {},
): FinderQuest {
  return {
    quest: { ...FOX_QUEST, ...quest },
    seal: "L",
    openTasks: OPEN_TASK_COUNT,
    runningRite: undefined,
    lastActive: "2026-11-24T12:00:00.000Z",
    activity: "active yesterday",
    resting: false,
    ...more,
  };
}

const LIFE = row({ id: questIdFixture(), name: "Life", life: true });
const SHARED = row(
  { id: questIdFixture(), name: "Choir", sharing: { kind: "shared" } },
  { lastActive: "2026-11-20T12:00:00.000Z" },
);
const BREAD = row(
  { id: questIdFixture(), name: "Bread" },
  { lastActive: "2026-11-01T12:00:00.000Z" },
);
// A task the search found in the fox quest.
function task(text: string, more: Partial<FoundTask> = {}): FoundTask {
  return {
    id: LIST_ITEM_ID.parse(crypto.randomUUID()),
    listId: LIST_ID.parse(crypto.randomUUID()),
    text,
    quest: { id: FOX_QUEST.id, name: FOX_QUEST.name, shared: false },
    done: false,
    earlier: false,
    repeats: undefined,
    ...more,
  };
}

function finder(
  quests: readonly FinderQuest[],
  allQuests = false,
  search = "",
  found: readonly FoundTask[] = [],
): JSX.Element {
  return (
    <QuestFinder
      found={found}
      allQuests={allQuests}
      quests={quests}
      search={search}
    />
  );
}

function viewButton(label: string): Locator {
  return page.getByRole(...named("button", label));
}

function questList(): Locator {
  return page.getByRole(...named("region", QUEST_RESULTS));
}

function questNames(): string[] {
  return questList()
    .getByRole("link")
    .elements()
    .map((link) => link.textContent);
}

describe("quest finder", () => {
  afterEach(() => {
    const url = new URL(globalThis.location.href);
    url.search = "";
    globalThis.history.replaceState(null, "", url);
  });

  describe("use_case_view_quests", () => {
    test("keeps narrow side gutters and puts Quests before Open tasks as space allows", {
      tags: ["visual-pointer"],
    }, async () => {
      const viewport = { width: 960, height: 720 };
      const gutter = 12;
      applyTheme("parchment");
      await setViewport(viewport);
      const params = Promise.resolve({});
      const view = await render(
        <QuestListLayout params={params}>
          {finder([LIFE], false, "", [task("Water the ferns")])}
        </QuestListLayout>,
      );
      const tasks = page.getByRole(
        ...named("region", `${QUEST_FINDER_COPY.openTasksHeading} 1`),
      );
      await settled();
      const questBox = boxOfNow(questList());
      const taskBox = boxOfNow(tasks);

      expect(questBox.left).toBe(gutter);
      expect(taskBox.right).toBeCloseTo(viewport.width - gutter, 1);
      expect(taskBox.top).toBe(questBox.top);
      expect(taskBox.left).toBeGreaterThan(questBox.right);

      const longTask = task(
        "Water the ferns in the atrium, refill the watering cans, and take the orchids from the greenhouse to the classroom before the afternoon workshop.",
      );
      await view.rerender(
        <QuestListLayout params={params}>
          {finder([LIFE], false, "", [longTask])}
        </QuestListLayout>,
      );
      const stackedQuests = boxOfNow(questList());
      const stackedTasks = boxOfNow(tasks);

      expect(stackedTasks.top).toBeGreaterThan(stackedQuests.bottom);
      expect(stackedTasks.left).toBe(gutter);
      expect(stackedTasks.right).toBeCloseTo(viewport.width - gutter, 1);
    });

    test("opens Tasks Available and switches the same quest list to All Quests from the keyboard", {
      tags: ["keyboard-focus"],
    }, async () => {
      await render(
        finder([
          row({ status: "completed" }),
          BREAD,
          LIFE,
          { ...SHARED, openTasks: 0 },
        ]),
      );

      await expect
        .element(viewButton(QUEST_FINDER_COPY.tasksAvailable))
        .toHaveAttribute("aria-pressed", "true");
      expect(questNames()).toStrictEqual(["Life", "Bread"]);

      const results = questList().element();

      const all = viewButton(QUEST_FINDER_COPY.allQuests);
      all.element().focus();
      await userEvent.keyboard("{Enter}");

      await expect.element(all).toHaveAttribute("aria-pressed", "true");
      expect(questList().element()).toBe(results);
      expect(questNames()).toStrictEqual([
        "Life",
        FOX_QUEST.name,
        "Bread",
        "Choir",
      ]);
      await expect
        .element(page.getByRole(...named("button", QUEST_STATUS_COPY.restore)))
        .toBeVisible();
      expect(new URL(globalThis.location.href).searchParams.get("view")).toBe(
        "all",
      );
    });

    test("checks off an open task from Tasks Available and can undo it", {
      tags: ["feedback-recovery"],
    }, async () => {
      vi.mocked(changeListItemAction)
        .mockResolvedValueOnce({ kind: "saved", undoVersion: 7 })
        .mockResolvedValueOnce({ kind: "saved" });
      const water = task("Water the ferns");
      const rendered = await render(finder([row()], false, "", [water]));
      const box = page.getByRole(...named("checkbox", water.text));
      await box.click();
      await rendered.rerender(
        finder([row({}, { openTasks: 0 })], false, "", []),
      );

      await expect.element(box).not.toBeInTheDocument();
      await expect.element(page.getByText(LISTS_COPY.checkedOff)).toBeVisible();

      await page.getByRole(...named("button", LISTS_COPY.undo)).click();
      await rendered.rerender(finder([row()], false, "", [water]));

      await expect.element(box).not.toBeChecked();
      await expect
        .element(page.getByText(LISTS_COPY.undoneChange))
        .toBeVisible();
      expect(changeListItemAction).toHaveBeenLastCalledWith({
        questId: FOX_QUEST.id,
        listId: water.listId,
        change: { kind: "undo", version: 7 },
      });
    });

    test("shows each quest's open tasks, activity, running rite and sharing", {
      tags: ["discoverability"],
    }, async () => {
      await render(
        finder([
          row(
            { sharing: { kind: "joined", owner: "Rowan" } },
            { runningRite: "Capture", resting: true },
          ),
        ]),
      );
      const quest = questList().getByRole("listitem");
      await Promise.all(
        [
          `${QUEST_FINDER_COPY.openTasks(OPEN_TASK_COUNT)} · active yesterday`,
          QUEST_FINDER_COPY.running("Capture"),
          "Shared by Rowan",
          QUEST_FINDER_COPY.resting,
        ].map(async (text) => {
          await expect
            .element(quest.getByText(text, { exact: true }))
            .toBeVisible();
        }),
      );
    });

    test("restoring from All Quests keeps Undo available when the Restore button goes away", {
      tags: ["feedback-recovery"],
    }, async () => {
      vi.mocked(changeQuestStatusAction).mockResolvedValue({
        kind: "saved",
        message: "Quest restored.",
        change: {
          questId: FOX_QUEST.id,
          fromStatus: "completed",
          toStatus: "active",
          revision: 2,
        },
      });
      const view = await render(
        finder([row({ status: "completed", statusRevision: 1 })], true),
      );
      page
        .getByRole(...named("button", QUEST_STATUS_COPY.restore))
        .element()
        .focus();
      await userEvent.keyboard("{Enter}");

      await expect
        .element(page.getByRole(...named("button", QUEST_STATUS_COPY.undo)))
        .toBeVisible();

      await view.rerender(
        finder([row({ status: "active", statusRevision: 2 })], true),
      );

      await expect
        .element(page.getByRole(...named("link", FOX_QUEST.name)))
        .toBeVisible();
      await expect.element(page.getByRole("status")).toHaveFocus();
      expect(changeQuestStatusAction).toHaveBeenCalledTimes(1);
      await expect
        .element(page.getByRole(...named("button", QUEST_STATUS_COPY.undo)))
        .toBeVisible();
    });
  });

  describe("use_case_life", () => {
    test("pins Life first in All Quests even when it has no available tasks", async () => {
      expect.hasAssertions();

      await render(
        finder(
          [SHARED, { ...LIFE, openTasks: 0, lastActive: BREAD.lastActive }],
          true,
        ),
      );
      const life = questList().getByRole(...named("link", LIFE.quest.name));

      expect(questNames()).toStrictEqual([LIFE.quest.name, SHARED.quest.name]);
      await expect
        .element(
          questList().getByRole(...named("img", QUEST_FINDER_COPY.pinned)),
        )
        .toBeInTheDocument();
      await expect
        .element(life)
        .toHaveAttribute("href", `/quests/${LIFE.quest.id}`);
    });
  });

  describe("use_case_find_quest", () => {
    test("/ focuses the search", { tags: ["keyboard-focus"] }, async () => {
      await render(finder([row()]));
      await userEvent.keyboard("/");

      await expect
        .element(
          page.getByRole(...named("searchbox", QUEST_FINDER_COPY.searchLabel)),
        )
        .toHaveFocus();
    });

    test("finds quests of any status, Life too, by name, ignoring case, and marks the match", async () => {
      expect.hasAssertions();

      await render(
        finder([LIFE, row({ status: "abandoned" }), SHARED], false, "LI"),
      );
      const quests = page.getByRole(
        ...named("region", `${QUEST_FINDER_COPY.questsHeading} 1`),
      );

      await expect.element(quests).toBeVisible();
      await expect
        .element(quests.getByRole(...named("link", "Life")))
        .toBeVisible();
      await expect
        .element(quests.getByText("Li", { exact: true }))
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("link", "Choir")))
        .not.toBeInTheDocument();
    });

    test("checks off a found task in place, with its quest and a link to it", async () => {
      let finish: (() => void) | undefined;
      vi.mocked(changeListItemAction).mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = (): void => {
              resolve({ kind: "saved" });
            };
          }),
      );
      const water = task("Water the ferns", {
        repeats: { cadence: "weekly", streak: 4 },
      });
      await render(finder([row()], false, "fern", [water]));
      const tasks = page.getByRole(
        ...named(
          "region",
          `${QUEST_FINDER_COPY.tasksHeading} ${QUEST_FINDER_COPY.taskCounts(1, 0)}`,
        ),
      );

      await expect
        .element(tasks.getByText(`${FOX_QUEST.name} · 4-week streak`))
        .toBeVisible();
      await expect
        .element(tasks.getByRole(...named("img", "Repeats weekly")))
        .toBeVisible();
      await expect
        .element(
          tasks.getByRole(
            ...named("link", QUEST_FINDER_COPY.openTaskLabel(FOX_QUEST.name)),
          ),
        )
        .toHaveAttribute("href", `/quests/${FOX_QUEST.id}`);

      // Checking it off changes the counts in the group's name.
      const box = page.getByRole(...named("checkbox", water.text));
      await box.click();

      await expect.element(box).toBeChecked();
      expect(changeListItemAction).toHaveBeenCalledWith({
        questId: FOX_QUEST.id,
        listId: water.listId,
        change: { kind: "check", id: water.id, checkedOff: true },
      });

      finish?.();
    });

    test("folds tasks checked off before today under a button", async () => {
      await render(
        finder([row()], false, "fern", [
          task("Repot the fern"),
          task("Buy a fern", { done: true, earlier: true }),
        ]),
      );

      await expect
        .element(page.getByRole(...named("checkbox", "Buy a fern")))
        .not.toBeInTheDocument();

      const more = page.getByRole(
        ...named("button", QUEST_FINDER_COPY.showEarlier(1)),
      );
      await more.click();

      await expect
        .element(page.getByRole(...named("checkbox", "Buy a fern")))
        .toBeChecked();
      await expect
        .element(
          page.getByRole(...named("button", QUEST_FINDER_COPY.hideEarlier)),
        )
        .toHaveAttribute("aria-expanded", "true");
    });

    test("clears the search on Escape and brings the list back", {
      tags: ["keyboard-focus"],
    }, async () => {
      await render(finder([row()], false, "fern", [task("Repot the fern")]));
      const search = page.getByRole(
        ...named("searchbox", QUEST_FINDER_COPY.searchLabel),
      );
      await search.click();
      await userEvent.keyboard("{Escape}");

      await expect.element(search).toHaveValue("");
      await expect
        .element(viewButton(QUEST_FINDER_COPY.tasksAvailable))
        .toHaveAttribute("aria-pressed", "true");
    });
  });

  describe("Quests on phones", () => {
    const cases = [NARROWEST_VIEWPORT, PHONE_VIEWPORT].flatMap((viewport) =>
      THEME_MODES.map((mode) => ({ viewport, mode })),
    );

    test.for(cases)(
      "the browse views and a long shared quest fit $viewport.width px in $mode",
      {
        tags: ["visual-pointer"],
      },
      async ({ viewport, mode }) => {
        applyTheme("parchment", mode);
        await setViewport(viewport);
        const name = "One layer up: interface, associativity explorer";
        await render(
          finder([
            row(
              { name, sharing: { kind: "joined", owner: "Rowan" } },
              { runningRite: "Brainstorm" },
            ),
          ]),
        );

        await expect
          .element(page.getByRole(...named("link", name)))
          .toBeVisible();

        const active = viewButton(QUEST_FINDER_COPY.tasksAvailable);
        const completed = viewButton(QUEST_FINDER_COPY.allQuests);
        await settled();
        for (const tab of [active.element(), completed.element()]) {
          const box = boxOfNow(tab);

          expect(box.left).toBeGreaterThanOrEqual(0);
          expect(box.right).toBeLessThanOrEqual(viewport.width);
          expect(box.height).toBeGreaterThanOrEqual(TAB_TARGET_PX);
        }

        expect(getComputedStyle(active.element()).backgroundColor).not.toBe(
          getComputedStyle(completed.element()).backgroundColor,
        );
        expect(pageScrollWidth()).toBeLessThanOrEqual(viewport.width);
        expect(smallTargets(await measureTargets())).toStrictEqual([]);
      },
    );
  });
});
