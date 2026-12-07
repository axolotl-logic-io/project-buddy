import type { Route } from "next";
import type { QuestId } from "@/ids.ts";
import type { ListId } from "./list.ts";
import type { ListItemId } from "./list-item.ts";

interface ListAddress {
  readonly questId: QuestId;
  readonly listId: ListId;
  readonly itemId?: ListItemId | undefined;
}

function listPath({ questId, listId, itemId }: ListAddress): Route {
  if (itemId === undefined) {
    return `/quests/${questId}?section=${listId}`;
  }
  return `/quests/${questId}?section=${listId}&item=${itemId}`;
}

export type { ListAddress };
export { listPath };
