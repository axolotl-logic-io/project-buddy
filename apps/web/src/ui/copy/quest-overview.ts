import type { ListType } from "@/lists/list.ts";
import type { StreakChain } from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "./cadence.ts";
import { formatCount } from "./count.ts";
import { LISTS_COPY } from "./lists.ts";
import { ZOTERO_COPY } from "./zotero.ts";

// Under each type's name in the New scroll dialog.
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
  // A recurring task's streak under its text in its scroll's section, and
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
  // The quest's pinned scrolls under its name, each shown in full, in the
  // order everyone in the quest gave them. Its heading counts them,
  // and its hint sits around the drag handle's grip.
  pinned: {
    title: "Pinned",
    count: (count: number): string => formatCount(count),
    dragHint: { before: "Drag", after: "to stack or pair scrolls" },
    // In place of the pinned scrolls while none is pinned.
    none: "Pin a scroll from All scrolls to show it here in full.",
    // A pinned Zotero Collection scroll's fold of its buried references.
    buried: (count: number): string => `${formatCount(count)} buried`,
    topics: "Topics",
  },
  // The pin buttons of a pinned scroll and of the All scrolls table, named for
  // the scroll.
  pin: (list: string): string => `Pin ${list}`,
  unpin: (list: string): string => `Unpin ${list}`,
  // The table of every scroll in the quest, under the pinned scrolls.
  allLists: {
    title: "All scrolls",
    count: (count: number): string => formatCount(count),
    pinned: "Pinned",
    type: "Type",
    name: "Name",
    size: "Size",
    // Under the table: the button that opens the New scroll dialog, and what
    // it says once a scroll is made.
    newList: "New scroll",
    made: (list: string): string => `Made ${list}.`,
  },
  // A pinned scroll's button that opens its Add dialog, and the dialog's
  // title, named for its scroll.
  addTo: (type: ListType, list: string): string =>
    `${LISTS_COPY.addListItem(type)} to ${list}`,
  // The dialog a pinned scroll's Add opens, which adds one imprint.
  adder: {
    text: (type: ListType): "Task" | "Imprint" => LISTS_COPY.itemLabel(type),
    add: "Add",
    adding: "Adding…",
    cancel: "Cancel",
    close: "Close",
    // Why the text is refused: the scroll has an imprint with that text.
    already: (text: string, done: boolean): string => {
      if (done) {
        return `“${text}” is already done.`;
      }
      return `“${text}” is already in this scroll.`;
    },
  },
  // The dialog that New scroll opens, which makes a scroll of the chosen type.
  newList: {
    title: "New scroll",
    close: "Close",
    create: "Create scroll",
    creating: "Creating the scroll…",
    failed: "The scroll wasn’t made. Try again.",
    hints: (type: ListType): string => NEW_LIST_HINTS[type],
    // Under each kind's name on the first step's tiles.
    tiles: (type: ListType): string => NEW_LIST_TILES[type],
    // The second step's title, for the kind chosen.
    titleOf: (type: ListType): string =>
      `New scroll · ${LISTS_COPY.types[type]}`,
    steps: "Steps",
    kind: "Kind",
    details: "Details",
    kindLegend: "Kind of scroll",
    next: "Next",
    back: "Back",
    cancel: "Cancel",
    loadingZotero: "Opening Zotero setup…",
  },
  performRite: "Perform a rite",
  // A scroll section's candle button, named for its scroll, that opens the
  // rite dialog.
  performRiteOn: (list: string): string => `Perform a rite on ${list}`,
  rite: {
    // Under the dialog's title, the scroll the rite will be performed on.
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
  // A scroll's size beside its name: a task scroll counts its open tasks.
  // A Zotero Collection scroll counts its references.
  listSize: (
    type: ListType,
    { total, open }: { readonly total: number; readonly open: number },
  ): string => {
    if (type === "task") {
      return `${formatCount(open)} open`;
    }
    if (type === "zotero-collection") {
      return ZOTERO_COPY.list.count(total);
    }
    return LISTS_COPY.itemCount(type, total);
  },
};

export { QUEST_OVERVIEW_COPY };
