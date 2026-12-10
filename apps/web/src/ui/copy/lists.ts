import type { SplitCopy } from "@/components/ui/editable-list-contract.ts";
import type { ListType } from "@/lists/list.ts";
import type { ListItemChange } from "@/lists/list-item.ts";
import type { StreakChain } from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "./cadence.ts";
import { formatCount } from "./count.ts";

function itemName(type: ListType | undefined): "task" | "imprint" {
  if (type === "task") {
    return "task";
  }
  return "imprint";
}

function itemLabel(type: ListType | undefined): "Task" | "Imprint" {
  if (type === "task") {
    return "Task";
  }
  return "Imprint";
}

function itemWithArticle(type: ListType): "a task" | "an imprint" {
  if (type === "task") {
    return "a task";
  }
  return "an imprint";
}

function itemCount(type: ListType, count: number): string {
  const noun = itemName(type);
  if (count === 1) {
    return `1 ${noun}`;
  }
  return `${formatCount(count)} ${noun}s`;
}

const LISTS_COPY = {
  heading: "Scrolls",
  settings: "Scroll settings",
  closeSettings: "Close scroll settings",
  save: "Save scroll",
  saved: "Scroll saved.",
  // The pencil beside the scroll's name in the trail, and its dialog.
  rename: {
    open: "Rename scroll",
    label: "Scroll name",
    save: "Save name",
    cancel: "Cancel name edit",
    saved: "Scroll name saved.",
    needsName: "A scroll needs a name.",
    tooLong: (maxLength: number): string =>
      `A scroll name has at most ${formatCount(maxLength)} characters. Choose a shorter one.`,
  },
  nameTaken: ({
    questName,
    listName,
  }: {
    readonly questName: string;
    readonly listName: string;
  }): string => `${questName} already has a scroll named ${listName.trim()}.`,
  unavailable: "This scroll is unavailable.",
  invalidChange: "This change is invalid.",
  changeProblems: {
    missing: "This scroll or imprint is unavailable.",
    "invalid-text":
      "Use 1 to 200 characters on one line. A Notes scroll allows up to 1000 characters across lines.",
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
  redo: "Redo",
  checkOff: "Check off",
  uncheck: "Uncheck",
  checkedOff: "Task checked off.",
  unchecked: "Task unchecked.",
  savedChange: "Change saved.",
  undoneChange: "Change undone.",
  redoneChange: "Change reapplied.",
  addListItem: (type: ListType): string => `Add ${itemName(type)}`,
  editListItem: (type: ListType): string => `Edit ${itemName(type)}`,
  removeListItem: (type: ListType): string => `Remove ${itemName(type)}`,
  changed: (change: ListItemChange, type: ListType): string => {
    if (change.kind === "check" && change.checkedOff) {
      return LISTS_COPY.checkedOff;
    }
    if (change.kind === "check") {
      return LISTS_COPY.unchecked;
    }
    if (change.kind === "split") {
      return `${itemLabel(type)} split into ${itemCount(type, change.texts.length)}.`;
    }
    return LISTS_COPY.savedChange;
  },
  split: (type: ListType): SplitCopy => {
    const noun = itemName(type);
    return {
      title: `Split ${noun}`,
      description: `Write each part as its own ${noun}. The parts replace this ${noun} in the same place.`,
      original: `This ${noun}`,
      parts: `New ${noun}s`,
      part: (number: number): string =>
        `${itemLabel(type)} ${formatCount(number)}`,
      removePart: (number: number): string =>
        `Remove ${noun} ${formatCount(number)}`,
      addPart: `Add another ${noun}`,
      pasteHint: `Paste several lines to make ${itemWithArticle(type)} from each.`,
      submit: (count: number): string => `Split into ${itemCount(type, count)}`,
      cancel: "Cancel",
      close: "Close",
      failed: "The split couldn’t be saved. Try again.",
    };
  },
  move: (type: ListType) => {
    const noun = itemName(type);
    return {
      title: `Move ${noun}`,
      menu: `Move ${noun}…`,
      description: `Choose a scroll in this quest or another. The ${noun} goes to the end of it.`,
      original: `This ${noun}`,
    };
  },
  thisQuest: (name: string): string => `${name} (this quest)`,
  noMoveLists: "No scrolls available.",
  sameTaskNumber: (name: string, number: number): string =>
    `It stays task #${formatCount(number)} in ${name}.`,
  newTaskNumber: (name: string, number: number): string =>
    `In ${name} it becomes task #${formatCount(number)}. Its repeat, checkmarks and streak come with it.`,
  becomesTask: (name: string, number: number): string =>
    `In ${name} it becomes task #${formatCount(number)}.`,
  leavesTasks: (name: string, hasCheckmarks: boolean): string => {
    if (hasCheckmarks) {
      return `Its task number, repeat, checkmarks and streak won’t carry over to ${name}.`;
    }
    return `It will lose its task number when moved to ${name}.`;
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
    if (count === 0) {
      return `${list} will leave ${from} for ${to}.`;
    }
    return `${list} and its ${itemCount(type, count)} will leave ${from} for ${to}.`;
  },
  runningPerformance: "End the performance before moving this scroll.",
  cancel: "Cancel",
  close: "Close",
  done: "Done",
  saveEdit: "Save",
  cancelEdit: "Cancel",
  actions: (type: ListType): string => `Actions for this ${itemName(type)}`,
  itemName,
  itemLabel,
  itemWithArticle,
  itemCount,
  typeTooLong:
    "Some imprints are too long for that type. Shorten them to one line of 200 characters or fewer first.",
  taskNumber: (number: number): string => `Task #${formatCount(number)}`,
  fields: {
    name: "Scroll name",
    type: "Type",
    quest: "Quest",
    list: "Scroll",
  },
  types: {
    essay: "Essay",
    plain: "Plain",
    task: "Tasks",
    "quick-note": "Notes",
    tally: "Tallies",
    date: "Dates",
    "zotero-collection": "Zotero Collection",
  },
} as const;

export { LISTS_COPY };
