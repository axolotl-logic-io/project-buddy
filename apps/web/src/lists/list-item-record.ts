import { z } from "zod";
import { QUEST_ID } from "@/ids.ts";
import { CADENCES } from "@/streaks/streaks.ts";
import { LIST_ID } from "./list.ts";
import { LIST_ITEM_DAY, LIST_ITEM_ID } from "./list-item.ts";

const SAVED_INSTANT = z.union([
  z.date(),
  z.iso.datetime().transform((value) => new Date(value)),
]);

const LIST_ITEM_RECORD = z.object({
  id: LIST_ITEM_ID,
  questId: QUEST_ID,
  listId: LIST_ID,
  position: z.number().int(),
  text: z.string(),
  taskNumber: z.number().int().positive().nullable(),
  checkedOff: z.boolean(),
  checkedOffOn: z.iso.date().nullable(),
  recurring: z.boolean(),
  cadence: z.enum(CADENCES),
  day: LIST_ITEM_DAY.nullable(),
  createdAt: SAVED_INSTANT,
  movedAt: SAVED_INSTANT.nullable().optional(),
  recurringSince: SAVED_INSTANT.nullable().optional(),
});

export { LIST_ITEM_RECORD, SAVED_INSTANT };
