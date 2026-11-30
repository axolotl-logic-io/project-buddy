import type { DayWords } from "@/components/date-words.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { List } from "@/lists/list-store.ts";
import type { LocalDate } from "@/streaks/streaks.ts";

// A date as the date dialog drafts it: its text and its day.
interface DateDraft {
  readonly text: string;
  readonly day: LocalDate;
}

// What the date dialog is for: adding a date, changing one, or moving a
// list item into a Dates list.
interface DateDialogPurpose {
  readonly title: string;
  readonly submit: string;
  readonly saving: string;
}

// A date's row on its list: its day in words, whether it is the date just
// saved, and what opens Change date from its leaf.
interface DatedRow {
  readonly words: DayWords;
  readonly fresh: boolean;
  readonly change: (item: ListItem, opener: HTMLElement) => void;
}

// Opens the dialog that moves a list item into a Dates list, to choose its
// day.
type MoveToDate = (item: ListItem, destination: List) => void;

export type { DateDialogPurpose, DateDraft, DatedRow, MoveToDate };
