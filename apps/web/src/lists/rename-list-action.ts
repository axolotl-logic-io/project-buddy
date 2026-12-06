"use server";

import { z } from "zod";
import { requireUser } from "@/auth/current-user.ts";
import { AppError } from "@/errors/app-error.ts";
import { QUEST_ID } from "@/ids.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import type { RenameState } from "@/ui/rename-state.ts";
import {
  LIST_ID,
  LIST_WORD,
  LIST_WORD_MAX,
  NAMED_LIST_SETTINGS,
} from "./list.ts";
import { readLists, saveList } from "./list-store.ts";

const RENAME_FORM = z.object({
  questId: QUEST_ID,
  listId: LIST_ID,
  name: LIST_WORD,
});

// Why a name was refused, in the words the rename dialog shows.
function refusal(issue: z.core.$ZodIssue | undefined): string {
  if (issue?.path[0] !== "name") {
    return LISTS_COPY.unavailable;
  }
  if (issue.code === "too_small") {
    return LISTS_COPY.rename.needsName;
  }
  if (issue.code === "too_big") {
    return LISTS_COPY.rename.tooLong(LIST_WORD_MAX);
  }
  return issue.message;
}

// Renames one of a quest's lists, keeping its type, items and place. A
// list that is missing, closed to the user or of a type that can't be
// renamed here, such as a Zotero collection, is unavailable.
async function renameListAction(
  _previous: RenameState,
  form: FormData,
): Promise<RenameState> {
  const user = await requireUser();
  const input = RENAME_FORM.safeParse(Object.fromEntries(form));
  if (!input.success) {
    return { kind: "invalid", message: refusal(input.error.issues[0]) };
  }
  const { questId, listId, name } = input.data;
  try {
    const list = (await readLists(user.id, questId)).find(
      ({ id }) => id === listId,
    );
    const type = NAMED_LIST_SETTINGS.shape.type.safeParse(list?.type).data;
    if (type === undefined) {
      return { kind: "invalid", message: LISTS_COPY.unavailable };
    }
    const saved = await saveList(user.id, questId, { name, type }, { listId });
    if (saved === undefined || saved === "invalid-text") {
      return { kind: "invalid", message: LISTS_COPY.unavailable };
    }
    if ("kind" in saved) {
      return { kind: "invalid", message: LISTS_COPY.nameTaken(saved) };
    }
    return { kind: "saved", name: saved.name };
  } catch (error) {
    if (error instanceof AppError) {
      return { kind: "invalid", message: error.message };
    }
    throw error;
  }
}

export { renameListAction };
