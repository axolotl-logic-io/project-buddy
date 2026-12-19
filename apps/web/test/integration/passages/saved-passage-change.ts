import type { GrimoireId } from "@/shared/domain/ids.ts";
import type { PassageId } from "@/shared/domain/passages/passage.ts";
import type { PassageHistoryRequest } from "@/shared/domain/passages/spell.ts";

function savedWithHistory(
  questId: GrimoireId,
  listId: PassageId,
  version: number,
  kind: "undo" | "redo" = "undo",
): { kind: "saved"; historyRequest: PassageHistoryRequest } {
  return {
    kind: "saved",
    historyRequest: { questId, listId, change: { kind, version } },
  };
}

export { savedWithHistory };
