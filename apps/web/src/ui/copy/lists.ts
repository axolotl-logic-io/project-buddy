import type { SplitCopy } from "@/components/ui/editable-list-contract.ts";
import type { ListItemChange } from "@/lists/list-item.ts";
import type { StreakChain } from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "./cadence.ts";
import { formatCount } from "./count.ts";

function imprintCount(count: number): string {
  if (count === 1) {
    return "1 imprint";
  }
  return `${formatCount(count)} imprints`;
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
  checkedOff: "Imprint checked off.",
  unchecked: "Imprint unchecked.",
  savedChange: "Change saved.",
  undoneChange: "Change undone.",
  redoneChange: "Change reapplied.",
  addListItem: "Add imprint",
  editListItem: "Edit imprint",
  removeListItem: "Remove imprint",
  changed: (change: ListItemChange): string => {
    if (change.kind === "check" && change.checkedOff) {
      return LISTS_COPY.checkedOff;
    }
    if (change.kind === "check") {
      return LISTS_COPY.unchecked;
    }
    if (change.kind === "split") {
      return `Imprint split into ${imprintCount(change.texts.length)}.`;
    }
    return LISTS_COPY.savedChange;
  },
  split: {
    title: "Split imprint",
    description:
      "Write each part as its own imprint. The parts replace this imprint in the same place.",
    original: "This imprint",
    parts: "New imprints",
    part: (number: number): string => `Imprint ${formatCount(number)}`,
    removePart: (number: number): string =>
      `Remove imprint ${formatCount(number)}`,
    addPart: "Add another imprint",
    pasteHint: "Paste several lines to make an imprint from each.",
    submit: (count: number): string => `Split into ${imprintCount(count)}`,
    cancel: "Cancel",
    close: "Close",
    failed: "The split couldn’t be saved. Try again.",
  } satisfies SplitCopy,
  move: {
    title: "Move imprint",
    menu: "Move imprint…",
    description:
      "Choose a scroll in this quest or another. The imprint goes to the end of it.",
    original: "This imprint",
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
    list: string,
    from: string,
    to: string,
    count: number,
  ): string => {
    if (count === 0) {
      return `${list} will leave ${from} for ${to}.`;
    }
    return `${list} and its ${imprintCount(count)} will leave ${from} for ${to}.`;
  },
  runningPerformance: "End the performance before moving this scroll.",
  cancel: "Cancel",
  close: "Close",
  done: "Done",
  saveEdit: "Save",
  cancelEdit: "Cancel",
  actions: "Actions for this imprint",
  imprintCount,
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
