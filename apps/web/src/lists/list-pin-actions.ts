"use server";

import { z } from "zod";
import { requireUser } from "@/auth/current-user.ts";
import { AppError } from "@/errors/app-error.ts";
import { QUEST_ID } from "@/ids.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { LIST_ID } from "./list.ts";
import { PIN_EDGE } from "./list-pin-layout.ts";
import { pinList, placePinnedList } from "./list-pin-store.ts";

// What a pin button or a pinned list's move shows once it was sent.
interface PinResult {
  readonly ok: boolean;
  readonly message?: string;
}

const PIN_ARGUMENTS = z.object({
  questId: QUEST_ID,
  listId: LIST_ID,
  pinned: z.boolean(),
});

const PLACE_ARGUMENTS = z
  .object({
    questId: QUEST_ID,
    listId: LIST_ID,
    target: LIST_ID.optional(),
    edge: PIN_EDGE.optional(),
  })
  .refine(({ target, edge }) => edge === undefined || target !== undefined);

function refused(error: unknown): PinResult {
  if (error instanceof AppError) {
    return { ok: false, message: error.message };
  }
  throw error;
}

// Pins the list after the quest's other pinned lists, or unpins it, for
// everyone in the quest.
async function pinListAction(
  questId: string,
  listId: string,
  pinned: boolean,
): Promise<PinResult> {
  const user = await requireUser();
  const input = PIN_ARGUMENTS.safeParse({ questId, listId, pinned });
  if (!input.success) {
    return { ok: false, message: LISTS_COPY.unavailable };
  }
  try {
    const outcome = await pinList(
      user.id,
      input.data.questId,
      input.data.listId,
      input.data.pinned,
    );
    if (outcome === "missing") {
      return { ok: false, message: LISTS_COPY.unavailable };
    }
    return { ok: true };
  } catch (error) {
    return refused(error);
  }
}

// Saves a pinned list’s placement for everyone in the quest.
async function placePinnedListAction(
  questId: string,
  listId: string,
  target: string | undefined,
  edge?: string,
): Promise<PinResult> {
  const user = await requireUser();
  const input = PLACE_ARGUMENTS.safeParse({ questId, listId, target, edge });
  if (!input.success) {
    return { ok: false, message: LISTS_COPY.unavailable };
  }
  try {
    const outcome = await placePinnedList(
      user.id,
      input.data.questId,
      input.data,
    );
    if (outcome === "missing") {
      return { ok: false, message: LISTS_COPY.unavailable };
    }
    return { ok: true };
  } catch (error) {
    return refused(error);
  }
}

export { pinListAction, placePinnedListAction };
