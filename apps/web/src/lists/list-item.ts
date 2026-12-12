import { z } from "zod";
import { QUEST_ID } from "@/ids.ts";
import { CADENCES } from "@/streaks/streaks.ts";
import { LIST_ID } from "./list.ts";

const LIST_ITEM_ID = z.guid().toLowerCase().brand<"ListItemId">();
type ListItemId = z.infer<typeof LIST_ITEM_ID>;

// A date's calendar day, such as 2026-12-03.
const LIST_ITEM_DAY = z.iso.date();

// How many list items a split can make from one.
const SPLIT_PARTS = { min: 2, max: 20 } as const;

const LIST_ITEM_CHANGE = z.discriminatedUnion("kind", [
  // A new list item, with an optional day for a date or cadence for a task.
  z.object({
    kind: z.literal("add"),
    text: z.string(),
    day: LIST_ITEM_DAY.optional(),
    cadence: z.enum(CADENCES).optional(),
  }),
  z.object({ kind: z.literal("undo"), version: z.number().int().positive() }),
  z.object({ kind: z.literal("redo"), version: z.number().int().positive() }),
  // A task made recurring with a cadence, or one-off with none.
  z.object({
    kind: z.literal("recurring"),
    id: LIST_ITEM_ID,
    cadence: z.enum(CADENCES).nullable(),
  }),
  // A text edit can also set a task's cadence. Omit it to keep the cadence.
  z.object({
    kind: z.literal("edit"),
    id: LIST_ITEM_ID,
    text: z.string(),
    cadence: z.enum(CADENCES).nullable().optional(),
  }),
  // A date's text and day changed together, as Change date saves them.
  z.object({
    kind: z.literal("date"),
    id: LIST_ITEM_ID,
    text: z.string(),
    day: LIST_ITEM_DAY,
  }),
  // A list item replaced by its parts, in its place: the first part keeps
  // the item, and the rest are new list items after it.
  z.object({
    kind: z.literal("split"),
    id: LIST_ITEM_ID,
    texts: z.array(z.string()).min(SPLIT_PARTS.min).max(SPLIT_PARTS.max),
  }),
  z.object({
    kind: z.literal("check"),
    id: LIST_ITEM_ID,
    checkedOff: z.boolean(),
  }),
  z.object({ kind: z.literal("remove"), id: LIST_ITEM_ID }),
  // A list item moved to the end of another list; into a Dates list, as a
  // date on day, or today without one.
  z.object({
    kind: z.literal("move"),
    id: LIST_ITEM_ID,
    destination: LIST_ID,
    destinationQuest: QUEST_ID.optional(),
    day: LIST_ITEM_DAY.optional(),
  }),
  z.object({
    kind: z.literal("place"),
    id: LIST_ITEM_ID,
    before: LIST_ITEM_ID.optional(),
  }),
]);

type ListItemChange = z.infer<typeof LIST_ITEM_CHANGE>;

const LIST_CHANGE_REQUEST = z.object({
  questId: QUEST_ID,
  listId: LIST_ID,
  change: LIST_ITEM_CHANGE,
});
type ListChangeRequest = z.infer<typeof LIST_CHANGE_REQUEST>;

export type { ListChangeRequest, ListItemChange, ListItemId };
export {
  LIST_CHANGE_REQUEST,
  LIST_ITEM_CHANGE,
  LIST_ITEM_DAY,
  LIST_ITEM_ID,
  SPLIT_PARTS,
};
