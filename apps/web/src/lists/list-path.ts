import type { Route } from "next";
import type { QuestId } from "@/ids.ts";
import type { ListId } from "./list.ts";

interface ListAddress {
  readonly questId: QuestId;
  readonly listId: ListId;
}

function listPath({ questId, listId }: ListAddress): Route {
  return `/quests/${questId}?section=${listId}`;
}

export { listPath };
