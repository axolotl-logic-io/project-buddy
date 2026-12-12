import { entryHolds } from "./works-cited.ts";
import type { ReferenceChange } from "./zotero.ts";
import type { ZoteroReference } from "./zotero-list-store.ts";

// What one person's view of a Zotero Collection list leaves out. The
// filters are that page's own: other people in the quest and Zotero never
// see them.
interface ReferenceFilters {
  // Leave out every reference shown as checked.
  readonly hideChecked: boolean;
  // Leave out every reference without a note.
  readonly withNotes: boolean;
  // Leave out every reference shown as checked that has no note.
  readonly uncheckedOrNotes: boolean;
}

const NO_FILTERS: ReferenceFilters = {
  hideChecked: false,
  withNotes: false,
  uncheckedOrNotes: false,
};

// How many of the filters are on.
function filtersOn({
  hideChecked,
  withNotes,
  uncheckedOrNotes,
}: ReferenceFilters): number {
  return Number(hideChecked) + Number(withNotes) + Number(uncheckedOrNotes);
}

// The reference's checkmark as the page shows it: a change waiting for the
// next sync, else the checkmark Zotero had at the last sync.
function shownCheck(reference: ZoteroReference): boolean {
  return reference.pending ?? reference.checked ?? false;
}

function passesFilters(
  reference: ZoteroReference,
  { hideChecked, withNotes, uncheckedOrNotes }: ReferenceFilters,
): boolean {
  const checked = shownCheck(reference);
  const noted = reference.notes.length > 0;
  if (hideChecked && checked) {
    return false;
  }
  if (noted) {
    return true;
  }
  return !(withNotes || (uncheckedOrNotes && checked));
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

// The list and its Buried section, each in saved order.
function splitReferences<Reference extends { readonly buried: boolean }>(
  references: readonly Reference[],
): {
  readonly open: readonly Reference[];
  readonly buried: readonly Reference[];
} {
  const open: Reference[] = [];
  const buried: Reference[] = [];
  for (const reference of references) {
    if (reference.buried) {
      buried.push(reference);
    } else {
      open.push(reference);
    }
  }
  return { open, buried };
}

function withMove(
  references: readonly ZoteroReference[],
  { id, before }: Extract<ReferenceChange, { kind: "move" }>,
): readonly ZoteroReference[] {
  const moved = references.find((reference) => reference.id === id);
  if (moved === undefined) {
    return references;
  }
  const rest = references.filter((reference) => reference.id !== id);
  let at = rest.findIndex((reference) => reference.id === before);
  if (at < 0) {
    at = rest.length;
  }
  return [...rest.slice(0, at), moved, ...rest.slice(at)];
}

// The references as the page shows them while a change saves.
function withReferenceChange(
  references: readonly ZoteroReference[],
  change: ReferenceChange,
): readonly ZoteroReference[] {
  if (change.kind === "move") {
    return withMove(references, change);
  }
  return references.map((reference) => {
    if (reference.id !== change.id) {
      return reference;
    }
    if (change.kind === "bury") {
      return { ...reference, buried: change.buried };
    }
    let pending: boolean | undefined = change.checked;
    if (change.checked === reference.checked) {
      pending = undefined;
    }
    return { ...reference, pending };
  });
}

export type { ReferenceFilters };
export {
  filtersOn,
  NO_FILTERS,
  referencesInView,
  shownCheck,
  splitReferences,
  withReferenceChange,
};
