import { isPast } from "@/lists/dates.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { List } from "@/lists/list-store.ts";
import {
  type LocalDate,
  streakChains,
  type TaskHistory,
} from "@/streaks/streaks.ts";

// Whether an item's text holds the search, ignoring case.
function holds({ text }: ListItem, search: string): boolean {
  return text.toLocaleLowerCase().includes(search.toLocaleLowerCase());
}

// What a list section shows of its list: a task list's open one-off tasks
// and every recurring task, done in its current period or not; a Dates
// list's dates of today, the quest's, or later; and every item of any
// other list.
function shownItems(
  list: List,
  contents: readonly ListItem[],
  today: LocalDate | undefined,
): ListItem[] {
  if (list.type === "date" && today !== undefined) {
    return contents.filter(({ day }) => day === null || !isPast(day, today));
  }
  if (list.type !== "task") {
    return [...contents];
  }
  return contents.filter(
    ({ checkedOff, recurring }) => recurring || !checkedOff,
  );
}

// Only numbered, recurring tasks have a streak to display.
function itemStreaks(
  items: readonly ListItem[],
  history: TaskHistory | undefined,
): ReturnType<typeof streakChains> {
  if (history === undefined) {
    return new Map();
  }
  return streakChains(
    history,
    items.flatMap(
      ({ taskNumber, text, checkedOff, recurring, cadence, createdAt }) => {
        if (taskNumber === null || !recurring) {
          return [];
        }
        return [
          { number: taskNumber, text, cadence, done: checkedOff, createdAt },
        ];
      },
    ),
  );
}

export { holds, itemStreaks, shownItems };
