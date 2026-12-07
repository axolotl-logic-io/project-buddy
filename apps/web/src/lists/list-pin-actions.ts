"use server";

import { z } from "zod";
import { requireUser } from "@/auth/current-user.ts";
import { AppError } from "@/errors/app-error.ts";
import { QUEST_ID } from "@/ids.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { LIST_ID } from "./list.ts";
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

const PLACE_ARGUMENTS = z.object({
  questId: QUEST_ID,
  listId: LIST_ID,
  before: LIST_ID.optional(),
});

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

// Moves a pinned list to just before another pinned list, or after the
// last when before is undefined, for everyone in the quest.
async function placePinnedListAction(
  questId: string,
  listId: string,
  before: string | undefined,
): Promise<PinResult> {
  const user = await requireUser();
  const input = PLACE_ARGUMENTS.safeParse({ questId, listId, before });
  if (!input.success) {
    return { ok: false, message: LISTS_COPY.unavailable };
  }
  try {
    const outcome = await placePinnedList(
      user.id,
      input.data.questId,
      input.data.listId,
      input.data.before,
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
