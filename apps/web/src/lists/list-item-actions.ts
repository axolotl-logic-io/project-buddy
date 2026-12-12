"use server";

import { requireUser } from "@/auth/current-user.ts";
import type {
  QuestActionResult,
  SavedQuestAction,
} from "@/components/use-quest-action.ts";
import { AppError } from "@/errors/app-error.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { LIST_CHANGE_REQUEST, type ListHistoryRequest } from "./list-item.ts";
import { writeListContents } from "./list-item-store.ts";
import { listPath } from "./list-path.ts";

interface SavedListChangeAction extends SavedQuestAction {
  readonly historyRequest?: ListHistoryRequest;
}

async function changeListItemAction(
  request: unknown,
): Promise<QuestActionResult<SavedListChangeAction>> {
  const user = await requireUser();
  const input = LIST_CHANGE_REQUEST.safeParse(request);
  if (!input.success) {
    return { kind: "problem", text: LISTS_COPY.invalidChange };
  }
  try {
    const { questId, listId, change } = input.data;
    const written = await writeListContents(user.id, questId, listId, change);
    if (written.result !== "saved") {
      return {
        kind: "problem",
        text: LISTS_COPY.changeProblems[written.result],
      };
    }
    const { version, destination } = written;
    let kind: ListHistoryRequest["change"]["kind"] = "undo";
    if (change.kind === "undo") {
      kind = "redo";
    }
    const saved: SavedListChangeAction = {
      kind: "saved",
      historyRequest: { questId, listId, change: { kind, version } },
    };
    if (destination === undefined) {
      return saved;
    }
    const { list: target, questId: to, questName, taskNumber } = destination;
    if (to !== questId) {
      return {
        ...saved,
        message: LISTS_COPY.movedAcross(target.name, questName, taskNumber),
        link: {
          href: listPath({ questId: to, listId: target.id }),
          label: LISTS_COPY.openMovedItemList(target.name),
        },
      };
    }
    if (target.type !== "date") {
      return { ...saved, message: LISTS_COPY.movedHere(target.name) };
    }
    return saved;
  } catch (error) {
    if (error instanceof AppError) {
      return { kind: "problem", text: error.message };
    }
    throw error;
  }
}

export { changeListItemAction };
