import { and, eq, inArray, or } from "drizzle-orm";
import { listOpenTo } from "@/accounts/owner-scope.ts";
import { getDb, type Transaction } from "@/db/client.ts";
import { essayCitations, outlineNodes } from "@/db/tables/essays.ts";
import { lists } from "@/db/tables/lists.ts";
import { zoteroLists, zoteroReferences } from "@/db/tables/zotero.ts";
import type { QuestId, UserId } from "@/ids.ts";
import { LIST_ID, type ListId } from "@/lists/list.ts";
import {
  WORKS_CITED_ENTRY,
  ZOTERO_REFERENCE_ID,
  type ZoteroReferenceId,
} from "@/zotero/zotero.ts";
import type {
  Citation,
  CitationCollection,
  CitationReference,
} from "./citation.ts";

type StoredCitation = typeof essayCitations.$inferSelect;
type CitationSource = typeof zoteroReferences.$inferSelect & {
  readonly workKey: string;
};

function workKey(library: string, item: string): string {
  return `${library}:${item}`;
}

function toCitation(row: StoredCitation): Citation {
  return {
    id: row.id,
    text: row.ownText ?? row.defaultText,
    defaultText: row.defaultText,
    ownText: row.ownText,
    entry: WORKS_CITED_ENTRY.parse(row.worksCited),
    href: row.referenceHref,
    referenceId: ZOTERO_REFERENCE_ID.nullable().parse(row.referenceId),
  };
}

// The quest's imported references, including empty collections.
async function citationCollections(
  user: UserId,
  questId: QuestId,
): Promise<CitationCollection[]> {
  const rows = await getDb()
    .select({
      id: lists.id,
      name: lists.name,
      library: zoteroLists.zoteroUserId,
      reference: zoteroReferences,
    })
    .from(lists)
    .innerJoin(zoteroLists, eq(zoteroLists.listId, lists.id))
    .leftJoin(zoteroReferences, eq(zoteroReferences.listId, lists.id))
    .where(and(eq(lists.questId, questId), listOpenTo(user)))
    .orderBy(lists.name, lists.id, zoteroReferences.position);
  return Array.from(
    Map.groupBy(rows, ({ id }) => id),
    ([id, group]) => ({
      id: LIST_ID.parse(id),
      name: group[0]?.name ?? "",
      references: group.flatMap(
        ({ reference, library }): CitationReference[] => {
          if (reference === null) {
            return [];
          }
          return [
            {
              id: ZOTERO_REFERENCE_ID.parse(reference.id),
              work: workKey(library, reference.itemKey),
              entry: WORKS_CITED_ENTRY.parse(reference.entry),
              defaultText: reference.defaultCitationText,
              href: reference.href,
              buried: reference.buried,
            },
          ];
        },
      ),
    }),
  );
}

// Zotero sync locks its list before updating references or detaching
// citations. Keep the same lock order for saves that carry or add citations.
async function lockCitationSources(
  tx: Transaction,
  { questId, essayId }: { readonly questId: QuestId; readonly essayId: ListId },
  {
    citationIds,
    referenceIds,
  }: {
    readonly citationIds: readonly string[];
    readonly referenceIds: readonly ZoteroReferenceId[];
  },
): Promise<Map<string, CitationSource>> {
  if (citationIds.length === 0) {
    return new Map();
  }
  const carried = tx
    .select({ id: essayCitations.referenceId })
    .from(essayCitations)
    .innerJoin(outlineNodes, eq(outlineNodes.id, essayCitations.nodeId))
    .where(
      and(
        eq(outlineNodes.essayId, essayId),
        inArray(essayCitations.id, citationIds),
      ),
    );
  const sources = tx
    .select({ id: zoteroReferences.listId })
    .from(zoteroReferences)
    .where(
      or(
        inArray(zoteroReferences.id, referenceIds),
        inArray(zoteroReferences.id, carried),
      ),
    );
  await tx
    .select({ id: zoteroLists.listId })
    .from(zoteroLists)
    .where(
      and(
        eq(zoteroLists.questId, questId),
        inArray(zoteroLists.listId, sources),
      ),
    )
    .orderBy(zoteroLists.listId)
    .for("share");
  if (referenceIds.length === 0) {
    return new Map();
  }
  const rows = await tx
    .select({ reference: zoteroReferences, library: zoteroLists.zoteroUserId })
    .from(zoteroReferences)
    .innerJoin(zoteroLists, eq(zoteroLists.listId, zoteroReferences.listId))
    .where(
      and(
        eq(zoteroReferences.questId, questId),
        inArray(zoteroReferences.id, referenceIds),
      ),
    );
  return new Map(
    rows.map(({ reference, library }) => [
      reference.id,
      { ...reference, workKey: workKey(library, reference.itemKey) },
    ]),
  );
}

export type { StoredCitation };
export { citationCollections, lockCitationSources, toCitation };
