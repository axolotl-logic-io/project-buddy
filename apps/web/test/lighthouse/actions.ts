import type { Locator, Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { periodName } from "@/components/calendar-days.ts";
import { getDb } from "@/db/client.ts";
import { listItems } from "@/db/tables/lists.ts";
import { writeListContents } from "@/lists/list-item-store.ts";
import { pinList } from "@/lists/list-pin-store.ts";
import { readLists, saveList } from "@/lists/list-store.ts";
import { localDate } from "@/streaks/streaks.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { PERFORMANCE_COPY } from "@/ui/copy/performances.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { NEW_QUEST_COPY } from "@/ui/copy/quests.ts";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";
import { TALLIES_COPY } from "@/ui/copy/tallies.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { quickAdd } from "../support/parts/quick-add/playwright.ts";
import { named } from "../support/stable/named.ts";
import {
  check as checkControl,
  click,
  fill,
  measureVisibility,
} from "../support/stable/playwright.ts";
import { testDatabaseTime } from "../support/test-database/clock-test-kit.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";
import type { ActionName, PageName } from "./options.ts";

const QUEST = "Lighthouse garden";
const TASK = "Order seeds";
const TALLY = "Waterings";
const TALLY_LIST = "Tallies";
const NEW_QUEST = "Lighthouse new quest";
const RITE = "Lighthouse rite";
const RITE_NAME = /^Lighthouse rite/u;
const QUEST_PATH = /\/quests\/[^/?]+$/u;

interface Action {
  readonly target: Locator;
  readonly outcome: () => Promise<void>;
}

function visible(target: Locator, marker: Locator): Action {
  return {
    target,
    outcome: async (): Promise<void> => measureVisibility(marker, "visible"),
  };
}

function button(page: Page | Locator, name: string): Locator {
  return page.getByRole(...named("button", name));
}

async function taskPeriodName(): Promise<string> {
  const yesterday = localDate(await testDatabaseTime(-1), "UTC");
  return HOME_COPY.square(TASK, periodName("daily", yesterday));
}

function markTask(page: Page, name: string, pressed: boolean): Action {
  return visible(
    page.getByRole(...named("button", name)),
    page.getByRole(...named("button", name, { pressed })),
  );
}

async function checkOff(page: Page): Promise<Action> {
  return markTask(page, await taskPeriodName(), true);
}

async function unmark(page: Page): Promise<Action> {
  const name = await taskPeriodName();
  const check = markTask(page, name, true);
  await click(check.target);
  await check.outcome();
  return markTask(page, name, false);
}

async function incrementTally(page: Page): Promise<Action> {
  const list = page.getByRole(...named("list", TALLY_LIST));
  await click(button(list, TALLIES_COPY.increment));
  await fill(
    list.getByRole(...named("spinbutton", TALLIES_COPY.incrementBy(TALLY))),
    "3",
  );
  return visible(
    button(list, TALLIES_COPY.add),
    page.getByText(TALLIES_COPY.saved, { exact: true }),
  );
}

async function addTask(page: Page): Promise<Action> {
  const dialog = await quickAdd.open(page);
  await quickAdd.prepare(dialog, "Buy gloves", "Tasks");
  return visible(
    quickAdd.submitButton(dialog),
    dialog.getByText(QUICK_ADD_COPY.savedToList(QUEST, "Tasks"), {
      exact: true,
    }),
  );
}

function messageBox(page: Page): Locator {
  return page.getByRole(...named("textbox", PERFORMANCE_COPY.message));
}

async function startPerformance(page: Page): Promise<Action> {
  await click(button(page, QUEST_OVERVIEW_COPY.performRiteOn("Tasks")));
  const dialog = page.getByRole(
    ...named("dialog", QUEST_OVERVIEW_COPY.performRite),
  );
  await checkControl(dialog.getByRole(...named("radio", RITE_NAME)));
  return visible(button(dialog, PERFORMANCE_COPY.start), messageBox(page));
}

async function sendMessage(page: Page): Promise<Action> {
  const start = await startPerformance(page);
  await click(start.target);
  await start.outcome();
  await fill(messageBox(page), "Plant tomatoes");
  return visible(
    button(page, PERFORMANCE_COPY.send),
    page.getByText("Noted.", { exact: true }),
  );
}

function startTimer(page: Page): Action {
  return visible(
    button(page, TIMER_COPY.start),
    page.getByRole(...named("region", TIMER_COPY.displayLabel)),
  );
}

async function startQuest(page: Page): Promise<Action> {
  await click(button(page, NEW_QUEST_COPY.open));
  const dialog = page.getByRole(...named("dialog", NEW_QUEST_COPY.title));
  await click(dialog.getByRole(...named("button", NEW_QUEST_COPY.next)));
  const details = page.getByRole(
    ...named(
      "dialog",
      NEW_QUEST_COPY.detailsTitle(NEW_QUEST_COPY.templates.starter.name),
    ),
  );
  await fill(
    details.getByRole(...named("textbox", NEW_QUEST_COPY.nameLabel)),
    NEW_QUEST,
  );
  return {
    target: button(details, NEW_QUEST_COPY.start),
    outcome: async (): Promise<void> => {
      const heading = page.getByRole(
        ...named("heading", NEW_QUEST, { level: 1 }),
      );
      await measureVisibility(heading, "visible", QUEST_PATH);
    },
  };
}

const ACTIONS: Record<
  ActionName,
  {
    readonly page: PageName;
    readonly prepare: (page: Page) => Action | Promise<Action>;
  }
> = {
  "check-off-task": { page: "home", prepare: checkOff },
  "uncheck-task": { page: "home", prepare: unmark },
  "increment-tally": { page: "overview", prepare: incrementTally },
  "quick-add-task": { page: "home", prepare: addTask },
  "start-performance": { page: "overview", prepare: startPerformance },
  "send-performance-message": { page: "overview", prepare: sendMessage },
  "start-timer": { page: "timer", prepare: startTimer },
  "start-quest": { page: "quests", prepare: startQuest },
};

async function seedAction(
  action: ActionName,
  testData: TestData,
  owner: Parameters<typeof saveList>[0],
): Promise<string> {
  const quest = await testData.quest(QUEST);
  const task = await testData.task(quest, TASK);
  const { [action]: target } = ACTIONS;
  if (action === "check-off-task" || action === "uncheck-task") {
    const [list] = await readLists(owner, quest.id);
    if (list === undefined) {
      throw new Error("The quest has no Tasks list");
    }
    await writeListContents(owner, quest.id, list.id, {
      kind: "recurring",
      id: task.id,
      cadence: "daily",
    });
    const yesterday = await testDatabaseTime(-1);
    await getDb()
      .update(listItems)
      .set({ createdAt: yesterday, recurringSince: yesterday })
      .where(eq(listItems.id, task.id));
  }
  if (action === "increment-tally") {
    const list = await saveList(owner, quest.id, {
      name: TALLY_LIST,
      type: "tally",
    });
    if (typeof list !== "object" || !("id" in list)) {
      throw new Error("Could not seed a tally list");
    }
    const seeded = await writeListContents(owner, quest.id, list.id, {
      kind: "add",
      text: TALLY,
    });
    if (seeded.result !== "saved") {
      throw new Error("Could not seed a tally");
    }
    // A list made after the quest's first starts unpinned, in All lists;
    // pinned, its tallies show on the Overview.
    if ((await pinList(owner, quest.id, list.id, true)) !== "saved") {
      throw new Error("Could not pin the tally list");
    }
    return `/quests/${quest.id}`;
  }
  if (target.page === "overview") {
    await testData.rite(RITE);
    return `/quests/${quest.id}`;
  }
  if (target.page === "home") {
    return "/";
  }
  return `/${target.page}`;
}

export { ACTIONS, seedAction };
