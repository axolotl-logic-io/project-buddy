import { entryHolds } from "./works-cited.ts";
import type { ZoteroReference } from "./zotero-list-store.ts";

// What one person's view of a Zotero Collection list leaves out. The
// filters are that page's own: other people in the quest and Zotero never
// see them.
interface ReferenceFilters {
  // Leave out every reference shown as checked.
  readonly hideChecked: boolean;
  // Leave out every reference without a note.
  readonly withNotes: boolean;
}

const NO_FILTERS: ReferenceFilters = { hideChecked: false, withNotes: false };

// How many of the filters are on.
function filtersOn(filters: ReferenceFilters): number {
  return Number(filters.hideChecked) + Number(filters.withNotes);
}

// The reference's checkmark as the page shows it: a change waiting for the
// next sync, else the checkmark Zotero had at the last sync.
function shownCheck(reference: ZoteroReference): boolean {
  return reference.pending ?? reference.checked ?? false;
}

function passesFilters(
  reference: ZoteroReference,
  { hideChecked, withNotes }: ReferenceFilters,
): boolean {
  if (hideChecked && shownCheck(reference)) {
    return false;
  }
  return !withNotes || reference.notes.length > 0;
}

// The references a search leaves, and of those, the ones the filters leave
// in view, each in the list's order. Waiting checkmarks and notes count as
// the page shows them.
function referencesInView(
  references: readonly ZoteroReference[],
  search: string,
  filters: ReferenceFilters,
): {
  readonly searched: readonly ZoteroReference[];
  readonly inView: readonly ZoteroReference[];
} {
  let searched = references;
  if (search.trim() !== "") {
    searched = references.filter((reference) =>
      entryHolds(reference.entry, search),
    );
  }
  let inView = searched;
  if (filtersOn(filters) > 0) {
    inView = searched.filter((reference) => passesFilters(reference, filters));
  }
  return { searched, inView };
}

export type { ReferenceFilters };
export { filtersOn, NO_FILTERS, referencesInView, shownCheck };
