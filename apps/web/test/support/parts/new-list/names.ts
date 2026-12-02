import type { ListType } from "@/lists/list.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

function newListKindName(type: ListType): string {
  return `${LISTS_COPY.types[type]} ${QUEST_OVERVIEW_COPY.newList.tiles(type)}`;
}

export { newListKindName };
