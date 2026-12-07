import { z } from "zod";
import { QUEST_ID, USER_ID } from "@/ids.ts";
import { LIST_ITEM_ID } from "./list-item.ts";
import { SAVED_INSTANT } from "./list-item-record.ts";

const LIST_ITEM_NOTE_ID = z.guid().toLowerCase().brand<"ListItemNoteId">();
type ListItemNoteId = z.infer<typeof LIST_ITEM_NOTE_ID>;

const NOTE_REVISION = z.number().int().nonnegative();
const NOTE_TARGET = z.object({
  id: LIST_ITEM_NOTE_ID,
  revision: NOTE_REVISION,
});

const LIST_ITEM_NOTE_REQUEST = z.object({
  questId: QUEST_ID,
  itemId: LIST_ITEM_ID,
  change: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("add"), text: z.string() }),
    z.object({
      kind: z.literal("edit"),
      ...NOTE_TARGET.shape,
      text: z.string(),
    }),
    z.object({ kind: z.literal("remove"), ...NOTE_TARGET.shape }),
    z.object({ kind: z.literal("undo"), ...NOTE_TARGET.shape }),
  ]),
});
type ListItemNoteRequest = z.infer<typeof LIST_ITEM_NOTE_REQUEST>;
type ListItemNoteChange = ListItemNoteRequest["change"];

const LIST_ITEM_NOTE_RECORD = z.object({
  ...NOTE_TARGET.shape,
  listItemId: LIST_ITEM_ID,
  authorId: USER_ID.nullable(),
  text: z.string(),
  createdAt: SAVED_INSTANT,
  editedAt: SAVED_INSTANT.nullable(),
});

interface ListItemNote {
  readonly id: ListItemNoteId;
  readonly text: string;
  readonly author: string | null;
  readonly createdAt: Date;
  readonly editedAt: Date | null;
  readonly revision: number;
}

export type {
  ListItemNote,
  ListItemNoteChange,
  ListItemNoteId,
  ListItemNoteRequest,
};
export { LIST_ITEM_NOTE_ID, LIST_ITEM_NOTE_RECORD, LIST_ITEM_NOTE_REQUEST };
