import {
  QUICK_ADD_MAX_LENGTH,
  type QuickAddTextProblem,
} from "@/lists/quick-add.ts";
import { formatCount } from "./count.ts";

const EMPTY = "Write something to add. Empty text can't be saved.";
const TOO_LONG: `Quick Add takes at most ${string} characters. Shorten it.` = `Quick Add takes at most ${formatCount(QUICK_ADD_MAX_LENGTH)} characters. Shorten it.`;

export const QUICK_ADD_COPY = {
  panelItem: "Quick Add",
  heading: "Quick Add",
  close: "Close Quick Add",
  intro: "Add to one of your quest's lists without opening it.",
  listLabel: "List",
  chooseList: "Choose a quest and a list.",
  listUnavailable: "That list is no longer available in an Active quest.",
  tooLongForList:
    "That list takes one line of up to 200 characters. Shorten the text or choose a list of notes.",
  savedToList: (quest: string, list: string): string =>
    `Saved to ${list} in ${quest}.`,
  savedCheckedOff: (quest: string, list: string): string =>
    `Saved to ${list} in ${quest}, checked off.`,
  questLabel: "Quick Add to",
  textLabel: "Text",
  checkedOffLabel: "Add it checked off",
  checkedOffHint: "For a task already done. It counts as checked off today.",
  textHint: `Up to ${formatCount(QUICK_ADD_MAX_LENGTH)} characters.`,
  save: "Add",
  saving: "Adding…",
  problem: (problem: QuickAddTextProblem): typeof EMPTY | typeof TOO_LONG => {
    if (problem === "empty") {
      return EMPTY;
    }
    return TOO_LONG;
  },
  failed: "The text couldn't be added. Try again.",
  noQuests:
    "Quick Add adds to an Active quest. Start a quest or restore one from Quests first.",
  noQuestsLink: "Go to Quests",
} as const;
