import type { Cadence, DayMark } from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { pageTitle } from "@/ui/copy/site.ts";
import { formatCount } from "./count.ts";

// Home, the signed-in landing page: the user's health and experience
// (src/ui/copy/health.ts), then the streaks of every recurring task
// across their quests, in a grid for each cadence (src/ui/copy/cadence.ts),
// and the site panel's link to it.
const MARK_TEXT: Readonly<Record<DayMark, string>> = {
  done: "done",
  missed: "not done",
  pending: "not done yet",
  unadded: "not added yet",
  untracked: "not started yet",
};

// A list in a Home add row's menu, by its quest.
function listName(quest: string, list: string): string {
  return `${quest} › ${list}`;
}

const HOME_COPY = {
  title: pageTitle("Home"),
  heading: "Home",
  headerLink: "Home",
  // The table's first column, which names each task, for screen readers.
  taskColumn: "Task",
  streakColumn: "Streak",
  today: "Today",
  // A quest's line above its tasks in a cadence's grid, after its name.
  recurringCount: (count: number, cadence: Cadence): string =>
    `· ${formatCount(count)} ${CADENCE_COPY.words(cadence).adverb}`,
  // A task's streak unit, after its number.
  streakUnit: (streak: number, cadence: Cadence): string => {
    const { one, many } = CADENCE_COPY.words(cadence);
    if (streak === 1) {
      return one;
    }
    return many;
  },
  // A square, by its accessible name; whether it is checked says whether
  // the task was done.
  square: (task: string, period: string): string => `${task}, ${period}`,
  // A square's period and mark, for screen readers.
  period: (period: string, mark: DayMark): string =>
    `${period}: ${MARK_TEXT[mark]}`,
  noTasks: (cadence: Cadence): string =>
    `No ${CADENCE_COPY.words(cadence).adverb} tasks yet.`,
  addTask: (cadence: Cadence): string =>
    `Add ${CADENCE_COPY.words(cadence).adverb} task`,
  add: "Add",
  taskField: "Task",
  listField: "List",
  listName,
  addHint: (cadence: Cadence): string =>
    `${CADENCE_COPY.repeats(cadence)}. Esc to close.`,
  taskAdded: (text: string, quest: string, list: string): string =>
    `Added “${text}” to ${listName(quest, list)}.`,
  legend:
    "Check a square to mark a task done in that day, week or month. One without a check-off ends a streak. Each starts at midnight in the quest owner’s time zone.",
  markUnavailable:
    "That can’t be changed. Only the last seven days, weeks or months can be marked.",
} as const;

export { HOME_COPY };
