// The text of Quests, the New quest form and a quest's overview page.

import { pageTitle } from "@/ui/copy/site.ts";
import { formatCount } from "./count.ts";

export const QUESTS_COPY = {
  title: pageTitle("Quests"),
  headerLink: "Quests",
  heading: "Quests",
  none: "No quests with this status.",
  needsName: "A quest needs a name.",
  nameTooLong: (maxLength: number): string =>
    `Use a shorter name, of at most ${formatCount(maxLength)} characters.`,
  motivationLabel: "Why do you want to complete this quest?",
  motivationHint: "Optional. Say what makes this quest matter to you.",
} as const;

export const QUEST_COPY = {
  rename: "Rename",
  titleLabel: "Quest title",
  saveTitle: "Save title",
  cancelTitle: "Cancel title edit",
  titleSaved: "Quest title saved.",
} as const;

// Starting a new quest (src/components/new-quest.tsx).
export const NEW_QUEST_COPY = {
  open: "New quest",
  title: "New quest",
  close: "Cancel the new quest",
  steps: "Steps",
  template: "Template",
  templateLegend: "Quest template",
  details: "Details",
  detailsTitle: (template: string): string => `New ${template} quest`,
  cancel: "Cancel",
  next: "Next",
  back: "Back",
  noLists: "No lists",
  templates: {
    starter: { name: "Starter", summary: "Three lists and three tasks." },
    blank: { name: "Blank", summary: "Make your own lists." },
  },
  nameLabel: "Name",
  start: "Start quest",
  invalid: "Check the quest’s name and try again.",
  invalidTemplate: "Choose a quest template and try again.",
  failed: "The quest couldn’t be started. Try again.",
  // Why a name can't be a quest's, as checkQuestName finds it.
  nameProblem: (problem: "missing" | "tooLong", maxLength: number): string => {
    if (problem === "tooLong") {
      return QUESTS_COPY.nameTooLong(maxLength);
    }
    return QUESTS_COPY.needsName;
  },
} as const;

// Life, pinned at the top of Quests (src/components/life-pin.tsx).
export const LIFE_COPY = {
  open: "Open",
  openLabel: (name: string): string => `Open ${name}`,
  progress: (done: number, total: number): string => {
    if (total === 0) {
      return "No recurring tasks yet";
    }
    if (done === total) {
      return `All ${formatCount(total)} recurring done today`;
    }
    return `${formatCount(done)} of ${formatCount(total)} recurring done today`;
  },
  suggested: "Suggested",
} as const;

// Finding a quest or a task on Quests (src/components/quest-finder.tsx).
export const QUEST_FINDER_COPY = {
  searchLabel: "Find a quest or task",
  searchPlaceholder: "Find a quest or task…",
  statuses: "Quests by status",
  sharedOnly: "Shared only",
  sortLabel: "Sort",
  sorts: {
    activity: "Recent activity",
    name: "Name",
    newest: "Newest",
  },
  running: (rite: string): string => `${rite} running`,
  justNow: "just now",
  resting: "Resting",
  active: (when: string): string => `active ${when}`,
  restingFor: (days: number): string =>
    `no activity for ${formatCount(days)} days`,
  doneThisWeek: (count: number): string =>
    `${formatCount(count)} done this week`,
  // After a quest's count of open tasks, set apart from it.
  open: "open",
  openTasks: (count: number): string => {
    if (count === 1) {
      return "1 open task";
    }
    return `${formatCount(count)} open tasks`;
  },
  questsHeading: "Quests",
  tasksHeading: "Tasks",
  taskCounts: (open: number, doneNow: number): string =>
    `${formatCount(open)} open · ${formatCount(doneNow)} done today`,
  noQuests: "No quests match.",
  noTasks: "No tasks match.",
  noneShared: "No shared quests with this status.",
  showEarlier: (count: number): string => {
    if (count === 1) {
      return "Show 1 task checked off earlier";
    }
    return `Show ${formatCount(count)} tasks checked off earlier`;
  },
  hideEarlier: "Hide tasks checked off earlier",
  openTask: "Open",
  openTaskLabel: (quest: string): string => `Open ${quest}`,
} as const;
