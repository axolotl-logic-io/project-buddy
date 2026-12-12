// One of a quest's lists as its Overview shows it, and the size the
// Overview gives it.
import type { Route } from "next";
import { shownItems } from "@/components/list-filters.ts";
import type { outlineSummary } from "@/essays/outline.ts";
import type { ListId } from "@/lists/list.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { List } from "@/lists/list-store.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { splitReferences } from "@/zotero/reference-view.ts";
import type { ZoteroReferenceSummary } from "@/zotero/zotero-list-store.ts";

// One of the quest's lists, with what it holds and where it opens.
interface FolioList {
  readonly list: List;
  // Every list item of an item list, done tasks and past dates too.
  readonly contents: readonly ListItem[];
  readonly href: Route;
  // The list's references, when it is a Zotero Collection list.
  readonly zotero?: readonly ZoteroReferenceSummary[] | undefined;
  readonly essay?: ReturnType<typeof outlineSummary> | undefined;
}

// Pins or unpins a list on its quest's Overview, for everyone in the quest.
type PinChanger = (list: ListId, pinned: boolean) => void;

// The list's size beside its name: an essay's word count, a Zotero
// Collection list's references outside Buried, and an item list's size as
// its pinned section counts it.
function folioSize(
  { list, contents, zotero, essay }: FolioList,
  today: LocalDate | undefined,
): string {
  if (essay !== undefined) {
    return ESSAY_COPY.words(essay.words);
  }
  if (zotero !== undefined) {
    return ZOTERO_COPY.list.count(splitReferences(zotero).open.length);
  }
  const shown = shownItems(list, contents, today);
  return QUEST_OVERVIEW_COPY.listSize(list.type, {
    total: shown.length,
    open: shown.filter(({ checkedOff }) => !checkedOff).length,
  });
}

export type { FolioList, PinChanger };
export { folioSize };
