import type { ListType } from "@/lists/list.ts";
import type { StreakChain } from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "./cadence.ts";
import { formatCount } from "./count.ts";
import { LISTS_COPY } from "./lists.ts";

// Under each type's name in the New list dialog.
const NEW_LIST_HINTS: Readonly<Record<ListType, string>> = {
  essay: "Outline topics and write paragraphs.",
  task: "Work to check off, once or on a schedule.",
  plain: "Anything to keep, one line each.",
  "quick-note": "Thoughts of up to 1000 characters, each with its date.",
  tally: "Counts of something done each day.",
  date: "Days to keep in mind, such as deadlines and birthdays, in day order.",
  "zotero-collection":
    "Works Cited entries from one of your Zotero collections.",
};

const NEW_LIST_TILES: Readonly<Record<ListType, string>> = {
  essay: "An outline and prose",
  task: "To check off",
  plain: "To keep",
  "quick-note": "Dated thoughts",
  tally: "Daily counts",
  date: "Days ahead",
  "zotero-collection": "Works Cited from your library",
};

const QUEST_OVERVIEW_COPY = {
  quest: "Quest",
  status: "Quest status",
  private: "Private",
  // A recurring task's streak under its text in its list's section, and
  // whether checking it off in its current day, week or month keeps the
  // streak going.
  streak: ({ cadence, streak, doneNow }: StreakChain): string => {
    if (streak === 0) {
      return "No streak yet";
    }
    const length = CADENCE_COPY.streak(cadence, streak);
    if (doneNow) {
      return length;
    }
    return `${length} · keep it going`;
  },
  // The quest's pinned lists under its name, each shown in full, in the
  // order everyone in the quest gave them. Its heading counts them,
  // and its hint sits around the drag handle's grip.
  pinned: {
    title: "Pinned",
    count: (count: number): string => formatCount(count),
    dragHint: { before: "drag", after: "to reorder" },
    // In place of the pinned lists while none is pinned.
    none: "Pin a list from All lists to show it here in full.",
    // A pinned list's fold of its done tasks, of a Dates list's past
    // dates, and of a Zotero Collection list's buried references.
    done: (count: number): string => `${formatCount(count)} done`,
    past: (count: number): string => `${formatCount(count)} past`,
    buried: (count: number): string => `${formatCount(count)} buried`,
    topics: "Topics",
  },
  // The pin buttons of a pinned list and of the All lists table, named for
  // the list.
  pin: (list: string): string => `Pin ${list}`,
  unpin: (list: string): string => `Unpin ${list}`,
  // The table of every list in the quest, under the pinned lists.
  allLists: {
    title: "All lists",
    count: (count: number): string => formatCount(count),
    pinned: "Pinned",
    type: "Type",
    name: "Name",
    size: "Size",
    // Under the table: the button that opens the New list dialog, and what
    // it says once a list is made.
    newList: "New list",
    made: (list: string): string => `Made ${list}.`,
  },
  // A pinned list's button that opens its Add dialog, and the dialog's
  // title, named for its list.
  addTo: (type: ListType, list: string): string =>
    `${LISTS_COPY.addListItem(type)} to ${list}`,
  // The dialog a pinned list's Add opens, which adds one list item.
  adder: {
    text: (type: ListType): string => {
      const noun = LISTS_COPY.listItemName(type);
      return `${noun.charAt(0).toLocaleUpperCase()}${noun.slice(1)}`;
    },
    add: "Add",
    adding: "Adding…",
    cancel: "Cancel",
    close: "Close",
    // Why the text is refused: the list has a list item with that text.
    already: (text: string, done: boolean): string => {
      if (done) {
        return `“${text}” is already done.`;
      }
      return `“${text}” is already on the list.`;
    },
  },
  // The dialog that New list opens, which makes a list of the chosen type.
  newList: {
    title: "New list",
    close: "Close",
    create: "Create list",
    creating: "Creating the list…",
    failed: "The list wasn’t made. Try again.",
    hints: (type: ListType): string => NEW_LIST_HINTS[type],
    // Under each kind's name on the first step's tiles.
    tiles: (type: ListType): string => NEW_LIST_TILES[type],
    // The second step's title, for the kind chosen.
    titleOf: (type: ListType): string => `New ${LISTS_COPY.types[type]} list`,
    steps: "Steps",
    kind: "Kind",
    details: "Details",
    kindLegend: "Kind of list",
    next: "Next",
    back: "Back",
    cancel: "Cancel",
    loadingZotero: "Opening Zotero setup…",
  },
  performRite: "Perform a rite",
  // A list section's candle button, named for its list, that opens the
  // rite dialog.
  performRiteOn: (list: string): string => `Perform a rite on ${list}`,
  rite: {
    // Under the dialog's title, the list the rite will be performed on.
    on: (list: string): string => `on ${list}`,
    builtIn: "Built in",
    own: "Yours",
    cancel: "Cancel",
    close: "Close",
  },
  // Under the quest panel's link to Members: how many are in the quest,
  // the owner included.
  membersHint: (count: number): string => {
    if (count === 1) {
      return "Just you. Invite others by email.";
    }
    return `${formatCount(count)} in this quest`;
  },
  // The panel beside the quest: Members, the quest's status, and the Timer.
  panel: {
    label: "Quest panel",
    expand: "Open quest panel",
    collapse: "Close quest panel",
  },
  // A list's size beside its name: a task list counts its open tasks, and
  // any other list counts all its items.
  listSize: (
    type: ListType,
    { total, open }: { readonly total: number; readonly open: number },
  ): string => {
    if (type === "task") {
      return `${formatCount(open)} open`;
    }
    const { one, many } = LISTS_COPY.nouns(type);
    if (total === 1) {
      return `1 ${one}`;
    }
    return `${formatCount(total)} ${many}`;
  },
};

export { QUEST_OVERVIEW_COPY };
