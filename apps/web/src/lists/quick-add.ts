// What Quick Add is: text the user adds to a list in one of their quests
// without opening it. The item takes the list's type. It imports nothing
// from the server, so forms and tests can use it.
import type { QuestSharing } from "@/quests/membership.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import type { ItemListType } from "./list.ts";

// The longest Quick Add text, in characters, once trimmed: a note's
// limit. A list of items or tasks takes less, and says so when saving.
const QUICK_ADD_MAX_LENGTH = 1000;

// Why typed Quick Add text can't be saved.
type QuickAddTextProblem = "empty" | "too-long";

// The typed text as it would be saved, trimmed, or why it can't be.
function checkQuickAddText(
  typed: string,
): { readonly text: string } | { readonly problem: QuickAddTextProblem } {
  const text = typed.trim();
  if (text.length === 0) {
    return { problem: "empty" };
  }
  if (text.length > QUICK_ADD_MAX_LENGTH) {
    return { problem: "too-long" };
  }
  return { text };
}

// An Active quest Quick Add can add to, how it is shared, its today, which
// a date starts on, and its lists with their types.
interface QuickAddQuest {
  readonly id: string;
  readonly name: string;
  readonly sharing: QuestSharing;
  readonly today: LocalDate;
  readonly lists: readonly {
    readonly id: string;
    readonly name: string;
    readonly type: ItemListType;
  }[];
}

// The text to add to a list and, for a Dates list, its day. A task can be
// added checked off, as done already.
interface QuickAddRequest {
  readonly questId: string;
  readonly listId: string;
  readonly text: string;
  readonly day?: LocalDate;
  readonly checkedOff?: boolean;
}

export type { QuickAddQuest, QuickAddRequest, QuickAddTextProblem };
export { checkQuickAddText, QUICK_ADD_MAX_LENGTH };
