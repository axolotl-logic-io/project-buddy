"use server";

import { requireUser } from "@/auth/current-user.ts";
import type { QuestActionResult } from "@/components/use-quest-action.ts";
import { AppError } from "@/errors/app-error.ts";
import { LIST_ITEM_NOTES_COPY as COPY } from "@/ui/copy/list-item-notes.ts";
import { LIST_ITEM_NOTE_REQUEST } from "./list-item-note.ts";
import { changeListItemNote } from "./list-item-note-store.ts";

async function changeListItemNoteAction(
  request: unknown,
): Promise<QuestActionResult> {
  const { id: user } = await requireUser();
  const input = LIST_ITEM_NOTE_REQUEST.safeParse(request).data;
  if (input === undefined) {
    return { kind: "problem", text: COPY.missing };
  }
  try {
    const result = await changeListItemNote(user, input);
    switch (result.kind) {
      case "saved":
        return result;
      case "invalid-text":
        return { kind: "problem", text: COPY.invalidText };
      case "changed":
        return { kind: "problem", text: COPY.changed };
      default:
        return { kind: "problem", text: COPY.missing };
    }
  } catch (error) {
    if (error instanceof AppError) {
      return { kind: "problem", text: error.message };
    }
    throw error;
  }
}

export { changeListItemNoteAction };
