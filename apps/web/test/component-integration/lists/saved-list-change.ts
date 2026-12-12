import type { QuestId } from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";
import type { ListHistoryRequest } from "@/lists/list-item.ts";

function savedWithHistory(
  questId: QuestId,
  listId: ListId,
  version: number,
  kind: "undo" | "redo" = "undo",
): { kind: "saved"; historyRequest: ListHistoryRequest } {
  return {
    kind: "saved",
    historyRequest: { questId, listId, change: { kind, version } },
  };
}

export { savedWithHistory };
