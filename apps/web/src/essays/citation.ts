import { z } from "zod";
import type { ListId } from "@/lists/list.ts";
import { entryHolds } from "@/zotero/works-cited.ts";
import {
  type WorksCitedEntry,
  ZOTERO_REFERENCE_ID,
  type ZoteroReferenceId,
} from "@/zotero/zotero.ts";

const LINE_BREAK = /[\r\n\u2028\u2029]/u;
const CITATION_TEXT_MAX = 80;
const CITATION_TEXT = z
  .string()
  .trim()
  .min(1)
  .refine(
    (text) =>
      !LINE_BREAK.test(text) && Array.from(text).length <= CITATION_TEXT_MAX,
  );

const CITATION_CHANGE = z.object({
  id: z.guid().toLowerCase(),
  referenceId: ZOTERO_REFERENCE_ID.optional(),
  ownText: CITATION_TEXT.nullable(),
});
type CitationChange = z.infer<typeof CITATION_CHANGE>;

interface CitationText {
  readonly id: string;
  readonly text: string;
}

interface Citation extends CitationText {
  readonly referenceId: ZoteroReferenceId | null;
  readonly href: string | null;
  readonly entry: WorksCitedEntry;
  readonly defaultText: string;
  readonly ownText: string | null;
}

interface CitationReference {
  readonly id: ZoteroReferenceId;
  readonly work: string;
  readonly entry: WorksCitedEntry;
  readonly defaultText: string | null;
  readonly href: string | null;
  readonly buried: boolean;
}

interface CitationCollection {
  readonly id: ListId;
  readonly name: string;
  readonly references: readonly CitationReference[];
}

function matchingReferences(
  collections: readonly CitationCollection[],
  search: string,
): {
  readonly groups: readonly CitationCollection[];
  readonly buried: readonly CitationCollection[];
  readonly buriedCount: number;
} {
  const seen = new Set<string>();
  const buriedMatches = new Map<string, CitationReference>();
  const groups = collections.map((collection) => ({
    ...collection,
    references: collection.references.filter((reference) => {
      if (seen.has(reference.work) || !entryHolds(reference.entry, search)) {
        return false;
      }
      if (reference.buried) {
        if (search.trim() !== "" && !buriedMatches.has(reference.work)) {
          buriedMatches.set(reference.work, reference);
        }
        return false;
      }
      seen.add(reference.work);
      return true;
    }),
  }));
  const buried = collections.map((collection) => ({
    ...collection,
    references: collection.references.filter(
      (reference) =>
        buriedMatches.get(reference.work) === reference &&
        !seen.has(reference.work),
    ),
  }));
  return {
    groups,
    buried,
    buriedCount: buried.reduce(
      (count, group) => count + group.references.length,
      0,
    ),
  };
}

function citationMarker(id: string): string {
  return `\uFFFC${id}\uFFFC`;
}

export type {
  Citation,
  CitationChange,
  CitationCollection,
  CitationReference,
  CitationText,
};
export { CITATION_CHANGE, CITATION_TEXT, citationMarker, matchingReferences };
