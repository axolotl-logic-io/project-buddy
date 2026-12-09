import type { SplitCopy } from "@/components/ui/editable-list-contract.ts";
import type { ListType } from "@/lists/list.ts";
import type { ListItemChange } from "@/lists/list-item.ts";
import type { StreakChain } from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "./cadence.ts";
import { formatCount } from "./count.ts";

const LIST_NOUNS: Readonly<
  Record<ListType, { readonly one: string; readonly many: string }>
> = {
  essay: { one: "paragraph", many: "paragraphs" },
  plain: { one: "item", many: "items" },
  task: { one: "task", many: "tasks" },
  "quick-note": { one: "note", many: "notes" },
  tally: { one: "tally", many: "tallies" },
  date: { one: "date", many: "dates" },
  "zotero-collection": { one: "reference", many: "references" },
};

function capitalized(word: string): string {
  return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
}

const LISTS_COPY = {
  heading: "Lists",
  settings: "List settings",
  closeSettings: "Close list settings",
  save: "Save list",
  saved: "List saved.",
  // The pencil beside the list's name in the trail, and its dialog.
  rename: {
    open: "Rename list",
    label: "List name",
    save: "Save name",
    cancel: "Cancel name edit",
    saved: "List name saved.",
    needsName: "A list needs a name.",
    tooLong: (maxLength: number): string =>
      `A list name has at most ${formatCount(maxLength)} characters. Choose a shorter one.`,
  },
  nameTaken: ({
    questName,
    listName,
  }: {
    readonly questName: string;
    readonly listName: string;
  }): string => `${questName} already has a list named ${listName.trim()}.`,
  unavailable: "This list is unavailable.",
  invalidChange: "This change is invalid.",
  changeProblems: {
    missing: "This list or item is unavailable.",
    "invalid-text":
      "Use 1 to 200 characters on one line for items, tasks, tallies and dates, or 1 to 1000 characters for quick notes.",
    unchanged: "Nothing changed.",
  },
  makeOneOff: "Make one-off",
  streakNote: ({ cadence, streak, doneNow }: StreakChain): string => {
    if (streak === 0) {
      return "Check it off to start a streak.";
    }
    const length = CADENCE_COPY.streak(cadence, streak);
    if (doneNow) {
      return `${length}.`;
    }
    return `${length}. Check it off to make it ${formatCount(streak + 1)}.`;
  },
  saveFailed: "The change could not be saved. Try again.",
  undo: "Undo",
  checkOff: "Check off",
  uncheck: "Uncheck",
  checkedOff: "Task checked off.",
  unchecked: "Task unchecked.",
  savedChange: "Change saved.",
  undoneChange: "Change undone.",
  listItemName: (type: ListType): string => {
    if (type === "quick-note") {
      return "quick note";
    }
    return LIST_NOUNS[type].one;
  },
  addListItem: (type: ListType): string => `Add ${LIST_NOUNS[type].one}`,
  editListItem: (type: ListType): string => `Edit ${LIST_NOUNS[type].one}`,
  removeListItem: (type: ListType): string => `Remove ${LIST_NOUNS[type].one}`,
  splitListItem: (type: ListType): string => `Split ${LIST_NOUNS[type].one}`,
  splitDone: (type: ListType, count: number): string =>
    `${capitalized(LIST_NOUNS[type].one)} split into ${formatCount(count)} ${LIST_NOUNS[type].many}.`,
  // The status a saved change to a list of the type shows.
  changed: (change: ListItemChange, type: ListType): string => {
    if (change.kind === "check" && change.checkedOff) {
      return LISTS_COPY.checkedOff;
    }
    if (change.kind === "check") {
      return LISTS_COPY.unchecked;
    }
    if (change.kind === "split") {
      return LISTS_COPY.splitDone(type, change.texts.length);
    }
    return LISTS_COPY.savedChange;
  },
  // The split dialog's words for a list item of the list's type.
  split: (type: ListType): SplitCopy => {
    const { one, many } = LIST_NOUNS[type];
    return {
      title: `Split ${one}`,
      description: `Write each part as its own ${one}. The parts replace this ${one}, in its place.`,
      original: `This ${one}`,
      parts: `New ${many}`,
      part: (number: number): string =>
        `${capitalized(one)} ${formatCount(number)}`,
      removePart: (number: number): string =>
        `Remove ${one} ${formatCount(number)}`,
      addPart: `Add another ${one}`,
      pasteHint: `Paste several lines to make a ${one} of each.`,
      submit: (count: number): string =>
        `Split into ${formatCount(count)} ${many}`,
      cancel: "Cancel",
      close: "Close",
      failed: "The split couldn’t be saved. Try again.",
    };
  },
  move: (
    type: ListType,
  ): {
    readonly title: string;
    readonly menu: string;
    readonly description: string;
    readonly original: string;
  } => {
    const { one } = LIST_NOUNS[type];
    const title = `Move ${one}`;
    return {
      title,
      menu: `${title}…`,
      description: `Choose a list in this quest or another. The ${one} goes to the end of it.`,
      original: `This ${one}`,
    };
  },
  thisQuest: (name: string): string => `${name} (this quest)`,
  noMoveLists: "No lists available.",
  sameTaskNumber: (name: string, number: number): string =>
    `It stays task #${formatCount(number)} in ${name}.`,
  newTaskNumber: (name: string, number: number): string =>
    `In ${name} it becomes task #${formatCount(number)}. Its repeat, checkmarks and streak come with it.`,
  becomesTask: (name: string, number: number): string =>
    `In ${name} it becomes task #${formatCount(number)}.`,
  leavesTasks: (
    { name, type }: { readonly name: string; readonly type: ListType },
    hasCheckmarks: boolean,
  ): string => {
    let article = "a";
    if (type === "plain") {
      article = "an";
    }
    const becomes = `It becomes ${article} ${LIST_NOUNS[type].one} in ${name}.`;
    if (hasCheckmarks) {
      return `${becomes} Its repeat, checkmarks and streak won’t carry over.`;
    }
    return becomes;
  },
  movedHere: (list: string): string => `Moved to ${list}.`,
  movedAcross: (list: string, quest: string, number: number | null): string => {
    if (number !== null) {
      return `Moved to ${list} in ${quest}, as task #${formatCount(number)}.`;
    }
    return `Moved to ${list} in ${quest}.`;
  },
  openMovedItemList: (list: string): string => `Open ${list}`,
  chooseMoveDay: (list: string): string => `Choose a day for ${list}`,
  listLeaves: (
    { name: list, type }: { readonly name: string; readonly type: ListType },
    from: string,
    to: string,
    count: number,
  ): string => {
    const { one, many } = LIST_NOUNS[type];
    if (count === 0) {
      return `${list} will leave ${from} for ${to}.`;
    }
    let noun = many;
    if (count === 1) {
      noun = one;
    }
    return `${list} and its ${formatCount(count)} ${noun} will leave ${from} for ${to}.`;
  },
  runningPerformance: "End the performance before moving this list.",
  cancel: "Cancel",
  close: "Close",
  done: "Done",
  saveEdit: "Save",
  cancelEdit: "Cancel",
  actions: (type: ListType): string =>
    `Actions for this ${LIST_NOUNS[type].one}`,
  // What a list calls its items, by the list's type.
  nouns: (type: ListType): { readonly one: string; readonly many: string } =>
    LIST_NOUNS[type],
  typeTooLong:
    "Some items are too long for that type. Shorten them to one line of 200 characters or fewer first.",
  taskNumber: (number: number): string => `Task #${formatCount(number)}`,
  fields: {
    name: "List name",
    type: "Type",
    quest: "Quest",
    list: "List",
  },
  types: {
    essay: "Essay",
    plain: "Items",
    task: "Tasks",
    "quick-note": "Notes",
    tally: "Tallies",
    date: "Dates",
    "zotero-collection": "Zotero Collection",
  },
};

export { LISTS_COPY };
