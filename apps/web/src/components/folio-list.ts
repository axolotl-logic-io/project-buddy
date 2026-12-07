// One of a quest's lists as its Overview shows it, and what the Overview
// reads from it: its size, and what of it holds the add box's search.
import type { Route } from "next";
import { holds, shownItems } from "@/components/list-filters.ts";
import type { outlineSummary } from "@/essays/outline.ts";
import type { QuestId } from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import { listPath } from "@/lists/list-path.ts";
import type { List } from "@/lists/list-store.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { splitReferences } from "@/zotero/reference-view.ts";
import { entryHolds, plainText } from "@/zotero/works-cited.ts";
import type { ZoteroList } from "@/zotero/zotero-list-store.ts";

// One of the quest's lists, with what it holds and where it opens.
interface FolioList {
  readonly list: List;
  // Every list item of an item list, done tasks and past dates too.
  readonly contents: readonly ListItem[];
  readonly href: Route;
  // The list's references, when it is a Zotero Collection list.
  readonly zotero?: ZoteroList | undefined;
  readonly essay?: ReturnType<typeof outlineSummary> | undefined;
}

// Pins or unpins a list on its quest's Overview, for everyone in the quest.
type PinChanger = (list: ListId, pinned: boolean) => void;

// A list item or reference that holds the search, with the place it opens.
interface FolioMatch {
  readonly id: string;
  readonly text: string;
  readonly href: Route;
}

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
    return ZOTERO_COPY.list.count(
      splitReferences(zotero.references).open.length,
    );
  }
  const shown = shownItems(list, contents, today);
  return QUEST_OVERVIEW_COPY.listSize(list.type, {
    total: shown.length,
    open: shown.filter(({ checkedOff }) => !checkedOff).length,
  });
}

// Every list item or reference of the list that holds the search, done,
// past and buried ones too, in the list's order. An essay's text isn't
// searched.
function folioMatches(
  questId: QuestId,
  { list, contents, href, zotero }: FolioList,
  search: string,
): FolioMatch[] {
  if (search === "") {
    return [];
  }
  if (zotero !== undefined) {
    return zotero.references
      .filter(({ entry }) => entryHolds(entry, search))
      .map(({ id, entry }) => ({ id, text: plainText(entry), href }));
  }
  return contents
    .filter((item) => holds(item, search))
    .map(({ id, text }) => ({
      id,
      text,
      href: listPath({ questId, listId: list.id, itemId: id }),
    }));
}

// The ids of the lists the quest pins, in their pinned order, after a
// change that is not yet saved: a list pinned goes last, one unpinned
// leaves, and one moved goes just before the list before, or last when
// before is undefined.
function withPinChange(
  pins: readonly ListId[],
  change:
    | { readonly kind: "pin"; readonly id: ListId; readonly pinned: boolean }
    | {
        readonly kind: "move";
        readonly id: ListId;
        readonly before: ListId | undefined;
      },
): readonly ListId[] {
  const rest = pins.filter((id) => id !== change.id);
  if (change.kind === "pin") {
    if (pins.includes(change.id) === change.pinned) {
      return pins;
    }
    if (change.pinned) {
      return [...rest, change.id];
    }
    return rest;
  }
  if (!pins.includes(change.id)) {
    return pins;
  }
  let at = rest.length;
  if (change.before !== undefined) {
    at = rest.indexOf(change.before);
    if (at < 0) {
      return pins;
    }
  }
  return [...rest.slice(0, at), change.id, ...rest.slice(at)];
}

export type { FolioList, FolioMatch, PinChanger };
export { folioMatches, folioSize, withPinChange };
