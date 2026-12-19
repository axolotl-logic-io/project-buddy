import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { lockAccountForWrite } from "@/server/infrastructure/db/account-write-lock.ts";
import {
  getDb,
  inTransaction,
  type Transaction,
} from "@/server/infrastructure/db/client.ts";
import { grimoireOpenTo } from "@/server/infrastructure/db/owner-scope.ts";
import { expireReads } from "@/server/infrastructure/db/read-cache.ts";
import {
  essayCitations,
  outlineNodes,
} from "@/server/infrastructure/db/tables/essays.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import { passages } from "@/server/infrastructure/db/tables/passages.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import type { StoredCitation } from "@/server/reads/essays/citation-reads.ts";
import {
  activeOutline,
  essayScope,
  insertion,
  paragraphView,
  previousInSection,
  type Row,
  type StoredNode,
  type StoredParagraph,
  sectionName,
  toNode,
} from "@/server/reads/essays/essay-reads.ts";
import { lockCitationSources } from "@/server/writes/essays/citation-store.ts";
import {
  recordWords,
  type WordChange,
} from "@/server/writes/essays/essay-word-store.ts";
import type { EssayAddress } from "@/shared/contracts/essays/essay-address.ts";
import type { OutlineResult } from "@/shared/contracts/essays/essay-outline.ts";
import {
  type CitationChange,
  citationMarker,
} from "@/shared/domain/essays/citation.ts";
import {
  CITATION_MARKER,
  moveOutline,
  NODE_ID,
  type NodeContent,
  type NodeId,
  type OutlineChange,
  type OutlineNode,
  outlineBranch,
  outlineChildren,
  PARAGRAPH_TEXT,
  wordCount,
} from "@/shared/domain/essays/outline.ts";
import type { UserId } from "@/shared/domain/ids.ts";
import {
  type ParagraphResult,
  type ParagraphView,
  type ParagraphWrite,
  splitParagraphs,
} from "@/shared/presentation/essays/paragraph.ts";

// Outline changes and paragraph saves share this lock before reading or
// changing nodes and awarding Writing events.
async function lockEssay(
  tx: Transaction,
  user: UserId,
  address: EssayAddress,
): Promise<boolean> {
  if (!(await lockAccountForWrite(tx, user))) {
    return false;
  }
  // A Writing event references its quest. Lock it before its essay so a
  // concurrent quest deletion can cascade without a lock cycle.
  const [quest] = await tx
    .select({ id: quests.id })
    .from(quests)
    .where(and(eq(quests.id, address.questId), grimoireOpenTo(user)))
    .for("key share");
  if (quest === undefined) {
    return false;
  }
  const [essay] = await tx
    .select({ id: passages.id })
    .from(passages)
    .where(essayScope(user, address))
    .for("update");
  return essay !== undefined;
}

async function lockOutline(
  tx: Transaction,
  user: UserId,
  address: EssayAddress,
): Promise<StoredNode[] | undefined> {
  if (!(await lockEssay(tx, user, address))) {
    return;
  }
  const rows = await tx
    .select()
    .from(outlineNodes)
    .where(eq(outlineNodes.essayId, address.essayId))
    .orderBy(outlineNodes.position);
  return rows.map(toNode);
}

interface OutlineWrite {
  readonly tx: Transaction;
  readonly address: EssayAddress;
  readonly user: UserId;
  readonly at: Date;
}

function outlineWordChanges(
  nodes: readonly OutlineNode[],
  removing = false,
): WordChange[] {
  return nodes.flatMap((node) => {
    if (node.kind !== "paragraph") {
      return [];
    }
    const words = wordCount(node.content);
    if (removing) {
      return [{ nodeId: node.id, wordsBefore: words, wordsAfter: 0 }];
    }
    return [{ nodeId: node.id, wordsBefore: 0, wordsAfter: words }];
  });
}

async function markRemoval(
  { tx, user, at }: OutlineWrite,
  node: StoredNode,
  removal: string | null,
): Promise<void> {
  await tx
    .update(outlineNodes)
    .set({ removal, version: node.version + 1, savedBy: user, updatedAt: at })
    .where(eq(outlineNodes.id, node.id));
}

async function changeWithin(
  write: OutlineWrite,
  change: OutlineChange,
): Promise<OutlineResult> {
  const { tx, user, address, at } = write;
  const rows = await lockOutline(tx, user, address);
  if (rows === undefined) {
    return { kind: "unavailable" };
  }
  if (change.kind === "move") {
    const { parentId } = change.to;
    const move = moveOutline(rows, change.id, change.to);
    if (typeof move === "string") {
      return { kind: move };
    }
    const ids = move
      .filter((each) => each.parentId === parentId)
      .map(({ id }) => id);
    const order = sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    );
    await tx
      .update(outlineNodes)
      .set({
        parentId,
        position: sql`array_position(array[${order}]::uuid[], ${outlineNodes.id}) - 1`,
      })
      .where(inArray(outlineNodes.id, ids));
    return { kind: "saved" };
  }
  const visibleChildren = outlineChildren(
    rows.filter(({ removal }) => removal === null),
  );
  const visible = outlineBranch(visibleChildren, null);

  if (change.kind === "add") {
    const place = insertion(visible, change);
    if (place === undefined) {
      return { kind: "destination" };
    }
    const { parentId } = place;
    const siblings = rows.filter((each) => each.parentId === parentId);
    const index = insertionIndex(siblings, change.after);
    const [inserted] = await insertNodes(write, parentId, { siblings, index }, [
      change.node,
    ]);
    const id = NODE_ID.parse(inserted?.id);
    await recordWords(
      write,
      "save",
      outlineWordChanges([{ ...change.node, id, parentId }]),
    );
    return { kind: "saved" };
  }

  if (change.kind === "undo" || change.kind === "remove") {
    const node = rows.find(({ id }) => id === change.id);
    let expected: string | null = null;
    let removal: string | null = null;
    let kind: "remove" | "restore" = "restore";
    if (change.kind === "undo") {
      expected = change.removal;
    } else {
      removal = crypto.randomUUID();
      kind = "remove";
    }
    if (
      node?.removal !== expected ||
      (node.parentId !== null &&
        !visible.some(({ id }) => id === node.parentId))
    ) {
      return { kind: "unavailable" };
    }
    await markRemoval(write, node, removal);
    await recordWords(
      write,
      kind,
      outlineWordChanges(
        [node, ...outlineBranch(visibleChildren, node.id)],
        kind === "remove",
      ),
    );
    if (removal !== null) {
      return { kind: "saved", undo: { id: node.id, removal } };
    }
    return { kind: "saved" };
  }
  const node = visible.find(({ id }) => id === change.id);
  if (node?.kind !== "section") {
    return { kind: "unavailable" };
  }
  await tx
    .update(outlineNodes)
    .set({ name: change.name, updatedAt: at })
    .where(eq(outlineNodes.id, node.id));
  return { kind: "saved" };
}

async function changeOutline(
  user: UserId,
  address: EssayAddress,
  change: OutlineChange,
  at = new Date(),
): Promise<OutlineResult> {
  const result = await withAppErrors("changeOutline", () =>
    inTransaction((tx) => changeWithin({ tx, user, address, at }, change)),
  );
  if (result.kind === "saved") {
    expireReads({ accounts: [user], quests: [address.questId] });
  }
  return result;
}

async function removeEssay(
  user: UserId,
  address: EssayAddress,
): Promise<boolean> {
  const removed = await withAppErrors("removeEssay", () =>
    getDb()
      .delete(passages)
      .where(essayScope(user, address))
      .returning({ id: passages.id }),
  );
  if (removed.length > 0) {
    expireReads({ quests: [address.questId] });
  }
  return removed.length > 0;
}

function insertionIndex(
  siblings: readonly StoredNode[],
  after: NodeId | undefined,
): number {
  if (after === undefined) {
    return siblings.length;
  }
  return siblings.findIndex(({ id }) => id === after) + 1;
}

async function paragraphCitations(
  tx: Transaction,
  ids: readonly NodeId[],
): Promise<StoredCitation[]> {
  if (ids.length === 0) {
    return [];
  }
  return await tx
    .select()
    .from(essayCitations)
    .where(inArray(essayCitations.nodeId, ids));
}

async function paragraphConflict(
  tx: Transaction,
  node: StoredParagraph,
  section: string | null,
): Promise<ParagraphResult> {
  let savedBy: string | null = null;
  if (node.savedBy !== null) {
    const [author] = await tx
      .select({ name: users.name, email: users.email })
      .from(users)
      .where(eq(users.id, node.savedBy));
    savedBy = author?.name ?? author?.email ?? null;
  }
  let latest: ParagraphView | undefined;
  if (node.removal === null) {
    latest = paragraphView(
      node,
      section,
      await paragraphCitations(tx, [node.id]),
    );
  }
  return {
    kind: "conflict",
    latest,
    version: node.version,
    savedBy,
    savedAt: node.updatedAt,
  };
}

function storedParagraph(row: Row | undefined): StoredParagraph {
  if (row === undefined) {
    throw new Error("The paragraph write did not return a row");
  }
  const node = toNode(row);
  if (node.kind !== "paragraph") {
    throw new Error("The paragraph write returned a section");
  }
  return node;
}

async function reviseProse(
  { tx, user, at }: OutlineWrite,
  node: StoredParagraph,
  content: string,
): Promise<StoredParagraph> {
  const [row] = await tx
    .update(outlineNodes)
    .set({
      content,
      removal: null,
      version: node.version + 1,
      savedBy: user,
      updatedAt: at,
    })
    .where(eq(outlineNodes.id, node.id))
    .returning();
  return storedParagraph(row);
}

async function insertNodes(
  { tx, user, at, address: { essayId } }: OutlineWrite,
  parentId: NodeId | null,
  {
    siblings,
    index,
  }: { readonly siblings: readonly StoredNode[]; readonly index: number },
  nodes: readonly NodeContent[],
): Promise<Row[]> {
  if (nodes.length === 0) {
    return [];
  }
  const sibling = siblings[index];
  const position = sibling?.position ?? (siblings.at(-1)?.position ?? -1) + 1;
  if (sibling !== undefined) {
    await tx
      .update(outlineNodes)
      .set({ position: sql`${outlineNodes.position} + ${nodes.length}` })
      .where(
        and(
          eq(outlineNodes.essayId, essayId),
          sql`${outlineNodes.parentId} is not distinct from ${parentId}`,
          gte(outlineNodes.position, position),
        ),
      );
  }
  const inserted = await tx
    .insert(outlineNodes)
    .values(
      nodes.map((node, offset): typeof outlineNodes.$inferInsert => {
        let savedBy: UserId | null = null;
        let kind: Row["kind"] = "topic";
        if (node.kind === "paragraph") {
          savedBy = user;
          kind = "paragraph";
        }
        return {
          ...node,
          kind,
          essayId,
          parentId,
          position: position + offset,
          savedBy,
          createdAt: at,
          updatedAt: at,
        };
      }),
    )
    .returning();
  return inserted.sort((left, right) => left.position - right.position);
}

async function arrangeCitations(
  { tx, address: { essayId } }: OutlineWrite,
  paragraphs: readonly StoredParagraph[],
  sources: ReadonlySet<string>,
  {
    ids,
    changes,
    references,
  }: {
    readonly ids: readonly string[];
    readonly changes: ReadonlyMap<string, CitationChange>;
    readonly references: Awaited<ReturnType<typeof lockCitationSources>>;
  },
): Promise<{
  readonly paragraphs: StoredParagraph[];
  readonly citations: StoredCitation[];
}> {
  if (ids.length === 0) {
    return { paragraphs: [...paragraphs], citations: [] };
  }
  const snapshots = await tx
    .select({ citation: essayCitations })
    .from(essayCitations)
    .innerJoin(outlineNodes, eq(outlineNodes.id, essayCitations.nodeId))
    .where(
      and(eq(outlineNodes.essayId, essayId), inArray(essayCitations.id, ids)),
    );
  const byId = new Map(
    snapshots.map(({ citation }) => [citation.id, citation]),
  );
  const used = new Set<string>();
  const revised: StoredCitation[] = [];
  const copies: (typeof essayCitations.$inferSelect)[] = [];
  const citations: StoredCitation[] = [];

  const updated = paragraphs.map((node) => {
    const content = node.content.replace(
      CITATION_MARKER,
      (marker: string): string => {
        const key = marker.slice(1, -1).toLowerCase();
        const change = changes.get(key);
        const reference = references.get(change?.referenceId ?? "");
        if (reference !== undefined && reference.defaultCitationText !== null) {
          const id = crypto.randomUUID();
          const copy = {
            id,
            nodeId: node.id,
            referenceId: reference.id,
            referenceHref: reference.href,
            workKey: reference.workKey,
            worksCited: reference.entry,
            defaultText: reference.defaultCitationText,
            ownText: change?.ownText ?? null,
          };
          copies.push(copy);
          citations.push(copy);
          return citationMarker(id);
        }
        const citation = byId.get(key);
        if (citation === undefined) {
          return marker;
        }
        let { ownText } = citation;
        if (change !== undefined) {
          ({ ownText } = change);
        }
        if (sources.has(citation.nodeId) && !used.has(citation.id)) {
          used.add(citation.id);
          const next = { ...citation, nodeId: node.id, ownText };
          if (
            citation.nodeId !== next.nodeId ||
            citation.ownText !== next.ownText
          ) {
            revised.push(next);
          }
          citations.push(next);
          return marker;
        }
        // A stale draft can still carry a citation split into another paragraph
        // by the winning save. Keep that paragraph's citation in place.
        const id = crypto.randomUUID();
        const copy = { ...citation, id, nodeId: node.id, ownText };
        copies.push(copy);
        citations.push(copy);
        return citationMarker(id);
      },
    );
    if (content === node.content) {
      return node;
    }
    return { ...node, content };
  });

  await Promise.all([
    ...revised.map(({ id, nodeId, ownText }) =>
      tx
        .update(essayCitations)
        .set({ nodeId, ownText })
        .where(eq(essayCitations.id, id)),
    ),
    ...updated
      .filter((node, index) => node !== paragraphs.at(index))
      .map(({ id, content }) =>
        tx.update(outlineNodes).set({ content }).where(eq(outlineNodes.id, id)),
      ),
  ]);
  if (copies.length > 0) {
    await tx.insert(essayCitations).values(copies);
  }
  return { paragraphs: updated, citations };
}

function editorPosition(
  visible: readonly StoredNode[],
  index: number,
  current: ParagraphView | undefined,
): ParagraphResult {
  const previous = visible
    .slice(0, index)
    .findLast(({ kind }) => kind === "paragraph");
  let nextIndex = index;
  if (current !== undefined) {
    nextIndex += 1;
  }
  const next = visible
    .slice(nextIndex)
    .find(({ kind }) => kind === "paragraph");
  return { kind: "saved", current, previous: previous?.id, next: next?.id };
}

async function saveWithin(
  write: OutlineWrite,
  change: ParagraphWrite,
  parts: readonly string[],
): Promise<ParagraphResult> {
  const { tx, user, address } = write;
  const rows = await lockOutline(tx, user, address);
  if (rows === undefined) {
    return { kind: "unavailable" };
  }
  const visible = activeOutline(rows);
  const byId = new Map(visible.map((node) => [node.id, node]));
  let existing: StoredParagraph | undefined;
  let index: number;
  let parentId: NodeId | null;
  if (change.id === undefined) {
    const place = insertion(visible, change);
    if (place === undefined) {
      return { kind: "unavailable" };
    }
    ({ parentId, index } = place);
  } else {
    const node: StoredNode | undefined = rows.find(
      ({ id }) => id === change.id,
    );
    if (
      node?.kind !== "paragraph" ||
      (node.parentId !== null && !byId.has(node.parentId))
    ) {
      return { kind: "unavailable" };
    }
    ({ parentId } = node);
    if (node.version !== change.version) {
      return paragraphConflict(tx, node, sectionName(byId, parentId));
    }
    existing = node;
    index = visible.findIndex(({ id }) => id === node.id);
    if (index < 0) {
      index = visible.length;
    }
  }

  let first = existing;
  let [text, ...rest] = parts;
  let removed: StoredParagraph | undefined;
  if (existing !== undefined && change.join === true) {
    first = previousInSection(visible, existing);
    if (first === undefined || existing.removal !== null) {
      return { kind: "unavailable" };
    }
    const joined = PARAGRAPH_TEXT.safeParse(
      [first.content, ...parts.slice(0, 1)].join(" "),
    ).data;
    if (joined === undefined) {
      return { kind: "invalid" };
    }
    text = joined;
    removed = existing;
  } else if (parts.length === 0) {
    removed = existing;
  }

  const markerIds = new Set(
    [text ?? "", ...rest].flatMap((part) =>
      Array.from(part.matchAll(CITATION_MARKER), ([marker]) =>
        marker.slice(1, -1).toLowerCase(),
      ),
    ),
  );
  const citationIds = [...markerIds];
  const citationChanges = new Map(
    (change.citations ?? [])
      .filter(({ id }) => markerIds.has(id))
      .map((citation) => [citation.id, citation]),
  );
  const referenceIds = [...citationChanges.values()].flatMap(
    ({ referenceId }) => referenceId ?? [],
  );
  const references = await lockCitationSources(tx, address, {
    citationIds,
    referenceIds,
  });
  if (
    referenceIds.some(
      (id) => (references.get(id)?.defaultCitationText ?? null) === null,
    )
  ) {
    return { kind: "reference-unavailable" };
  }

  const changes: WordChange[] = [];
  if (removed !== undefined && removed.removal === null) {
    await markRemoval(write, removed, crypto.randomUUID());
    changes.push({
      nodeId: removed.id,
      wordsBefore: wordCount(removed.content),
      wordsAfter: 0,
    });
  }

  if (text === undefined) {
    await recordWords(write, "save", changes);
    return editorPosition(
      visible.filter(({ id }) => id !== removed?.id),
      index,
      undefined,
    );
  }

  const siblings = rows.filter((node) => node.parentId === parentId);
  const insertIndex = insertionIndex(siblings, first?.id ?? change.after);
  const written: StoredParagraph[] = [];
  if (first === undefined) {
    rest = [text, ...rest];
  } else {
    written.push(await reviseProse(write, first, text));
  }
  const inserted = (
    await insertNodes(
      write,
      parentId,
      { siblings, index: insertIndex },
      rest.map((content): NodeContent => ({ kind: "paragraph", content })),
    )
  ).map(storedParagraph);
  written.push(...inserted);
  const [primary, ...other] = written;
  if (primary === undefined) {
    throw new Error("The saved paragraph was not found");
  }
  changes.push(
    ...other.map((node) => ({
      nodeId: node.id,
      wordsBefore: 0,
      wordsAfter: wordCount(node.content),
    })),
  );

  const sources = new Set<string>([primary.id]);
  if (removed !== undefined) {
    sources.add(removed.id);
  }
  const saved = await arrangeCitations(write, written, sources, {
    ids: citationIds,
    changes: citationChanges,
    references,
  });
  const current = saved.paragraphs.at(0) ?? primary;
  let wordsBefore = 0;
  if (first?.removal === null) {
    wordsBefore = wordCount(first.content);
  }
  // A split or join is one save. Its rows share the receipt time, and the
  // edited paragraph comes last so Write can resume there.
  changes.push({
    nodeId: current.id,
    wordsBefore,
    wordsAfter: wordCount(text),
  });
  await recordWords(write, "save", changes);

  siblings.splice(insertIndex, 0, ...inserted);
  const removedId = removed?.id;
  const ordered = outlineChildren(
    rows.filter((node) => node.parentId !== parentId && node.removal === null),
  );
  ordered.set(
    parentId,
    siblings.flatMap((node) => {
      if (node.id === current.id) {
        return [current];
      }
      if (node.id === removedId || node.removal !== null) {
        return [];
      }
      return [node];
    }),
  );
  const active = outlineBranch(ordered, null);
  return editorPosition(
    active,
    active.findIndex(({ id }) => id === current.id),
    paragraphView(
      current,
      sectionName(byId, parentId),
      saved.citations.filter(({ nodeId }) => nodeId === current.id),
    ),
  );
}

async function saveParagraph(
  user: UserId,
  address: EssayAddress,
  change: ParagraphWrite,
  at = new Date(),
): Promise<ParagraphResult> {
  const parts = splitParagraphs(change.text);
  if (parts === undefined) {
    return { kind: "invalid" };
  }
  const result = await withAppErrors("saveParagraph", () =>
    inTransaction((tx) => saveWithin({ tx, user, address, at }, change, parts)),
  );
  if (result.kind === "saved") {
    expireReads({ accounts: [user], quests: [address.questId] });
  }
  return result;
}

export { changeOutline, removeEssay, saveParagraph };
