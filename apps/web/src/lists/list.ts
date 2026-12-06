import { z } from "zod";

const LIST_WORD_MAX = 80;
const LIST_ITEM_LINE_MAX = 200;
const QUICK_NOTE_MAX = 1000;
const LINE_BREAK = /[\r\n\u2028\u2029]/u;
const LIST_WORD = z
  .string()
  .trim()
  .min(1)
  .max(LIST_WORD_MAX)
  .refine((value) => !LINE_BREAK.test(value), "Use one line.");
const LIST_ID = z.guid().toLowerCase().brand<"ListId">();
type ListId = z.infer<typeof LIST_ID>;

// The types of list whose list items people write. Every item in a list
// has the list's type, and a list can change between these types.
const ITEM_LIST_TYPE = z.enum(["plain", "task", "quick-note", "tally", "date"]);
type ItemListType = z.infer<typeof ITEM_LIST_TYPE>;

// Every list type, including the types with their own content and settings.
const LIST_TYPE = z.enum([
  ...ITEM_LIST_TYPE.options,
  "zotero-collection",
  "essay",
]);
type ListType = z.infer<typeof LIST_TYPE>;

// The settings that a list of an item list type is saved with.
const LIST_SETTINGS = z.object({
  name: LIST_WORD,
  type: ITEM_LIST_TYPE,
});

type ListSettings = z.infer<typeof LIST_SETTINGS>;

const NAMED_LIST_SETTINGS = LIST_SETTINGS.extend({
  type: z.enum([...ITEM_LIST_TYPE.options, "essay"]),
});
type NamedListSettings = z.infer<typeof NAMED_LIST_SETTINGS>;

const STARTING_TASKS_NAME = "Tasks";
const STARTING_DATES_NAME = "Dates";

// The lists a new quest starts with, in order.
const QUEST_STARTING_LISTS: readonly ListSettings[] = [
  { name: STARTING_TASKS_NAME, type: "task" },
  { name: "Ideas", type: "plain" },
];

// The lists a new Life starts with, in order. Kept apart from a new
// quest's, so that changing one leaves the other alone.
const LIFE_STARTING_LISTS: readonly ListSettings[] = [
  { name: STARTING_TASKS_NAME, type: "task" },
  { name: "Ideas", type: "plain" },
  { name: STARTING_DATES_NAME, type: "date" },
];

function listItemLimit(
  type: ListType,
): typeof LIST_ITEM_LINE_MAX | typeof QUICK_NOTE_MAX {
  if (type === "quick-note") {
    return QUICK_NOTE_MAX;
  }
  return LIST_ITEM_LINE_MAX;
}

function listItemText(type: ListType): z.ZodType<string> {
  if (type === "quick-note") {
    return z.string().trim().min(1).max(QUICK_NOTE_MAX);
  }
  return z
    .string()
    .trim()
    .min(1)
    .max(LIST_ITEM_LINE_MAX)
    .refine((value) => !LINE_BREAK.test(value), "Use one line.");
}

// Whether an item already has this text, ignoring case.
function sameText({ text }: { readonly text: string }, entry: string): boolean {
  return text.toLocaleLowerCase() === entry.toLocaleLowerCase();
}

export type { ItemListType, ListId, ListSettings, ListType, NamedListSettings };
export {
  ITEM_LIST_TYPE,
  LIFE_STARTING_LISTS,
  LIST_ID,
  LIST_SETTINGS,
  LIST_TYPE,
  LIST_WORD,
  LIST_WORD_MAX,
  listItemLimit,
  listItemText,
  NAMED_LIST_SETTINGS,
  QUEST_STARTING_LISTS,
  STARTING_DATES_NAME,
  STARTING_TASKS_NAME,
  sameText,
};
