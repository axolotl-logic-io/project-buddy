import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { listOpenTo, questOpenTo } from "@/accounts/owner-scope.ts";
import { lockAccountForWrite } from "@/accounts/users-store.ts";
import { getDb, inTransaction, type Transaction } from "@/db/client.ts";
import { moveBefore } from "@/db/move-before.ts";
import { expireReads } from "@/db/read-cache.ts";
import {
  essayCitations,
  essayWordChanges,
  outlineNodes,
} from "@/db/tables/essays.ts";
import { lists } from "@/db/tables/lists.ts";
import { quests } from "@/db/tables/quests.ts";
import { users } from "@/db/tables/users.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import type { QuestId, UserId } from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";
import { keepQuestRead } from "@/quests/quest-reads.ts";
import { type CitationChange, citationMarker } from "./citation.ts";
import {
  citationCollections,
  lockCitationSources,
  type StoredCitation,
  toCitation,
} from "./citation-store.ts";
import { type EssayExport, flattenEssay } from "./essay-export.ts";
import { recordWords, type WordChange } from "./essay-word-store.ts";
import {
  CITATION_MARKER,
  CONTENT,
  type Destination,
  NODE_ID,
  type NodeId,
  type OutlineChange,
  type OutlineNode,
  outlineBranch,
  outlineChildren,
  outlineSummary,
  PARAGRAPH_TEXT,
  prosePreview,
  wordCount,
} from "./outline.ts";
import {
  type ParagraphEditorView,
  type ParagraphResult,
  type ParagraphTarget,
  type ParagraphView,
  type ParagraphWrite,
  paragraphText,
  splitParagraphs,
} from "./paragraph.ts";

interface EssayAddress {
  readonly questId: QuestId;
  readonly essayId: ListId;
}

interface EssayOutline {
  readonly nodes: readonly OutlineNode[];
  readonly lastEdited: NodeId | undefined;
  readonly previews?: Readonly<Record<string, string>>;
}

type OutlineResult =
  | {
      readonly kind: "saved";
      readonly undo?: { readonly id: NodeId; readonly removal: string };
    }
  | { readonly kind: "unavailable" | "destination" | "cycle" };

function essayScope(
  user: UserId,
  { questId, essayId }: EssayAddress,
): ReturnType<typeof and> {
  return and(
    eq(lists.questId, questId),
    eq(lists.id, essayId),
    eq(lists.type, "essay"),
    listOpenTo(user),
  );
}

type Row = typeof outlineNodes.$inferSelect;
type StoredNode = OutlineNode &
  Pick<Row, "position" | "removal" | "version" | "savedBy" | "updatedAt">;
type StoredParagraph = Extract<StoredNode, { kind: "paragraph" }>;

function outlineNode(
  row: Pick<Row, "id" | "parentId" | "kind" | "name" | "content">,
): OutlineNode {
  return {
    ...CONTENT.parse(row),
    id: NODE_ID.parse(row.id),
    parentId: NODE_ID.nullable().parse(row.parentId),
  };
}

function toNode(row: Row): StoredNode {
  return {
    ...outlineNode(row),
    position: row.position,
    removal: row.removal,
    version: row.version,
    savedBy: row.savedBy,
    updatedAt: row.updatedAt,
  };
}

async function readEssaySummary(
  user: UserId,
  questId: QuestId,
  essayId: ListId,
): Promise<ReturnType<typeof outlineSummary>> {
  "use cache";
  keepQuestRead(user, questId);
  return await withAppErrors("readEssaySummary", async () => {
    const rows = await getDb()
      .select({
        id: outlineNodes.id,
        parentId: outlineNodes.parentId,
        kind: outlineNodes.kind,
        name: outlineNodes.name,
        content: outlineNodes.content,
      })
      .from(outlineNodes)
      .innerJoin(lists, eq(lists.id, outlineNodes.essayId))
      .where(
        and(
          essayScope(user, { questId, essayId }),
          isNull(outlineNodes.removal),
        ),
      )
      .orderBy(outlineNodes.position);
    return outlineSummary(
      outlineBranch(outlineChildren(rows.map(outlineNode)), null),
    );
  });
}

async function readEssayOutline(
  user: UserId,
  questId: QuestId,
  essayId: ListId,
): Promise<EssayOutline> {
  "use cache";
  keepQuestRead(user, questId);
  return await withAppErrors("readEssayOutline", async () => {
    const db = getDb();
    const scope = essayScope(user, { questId, essayId });
    const [snapshot, edits] = await Promise.all([
      readEssaySnapshot(user, { questId, essayId }),
      db
        .selectDistinctOn([essayWordChanges.nodeId], {
          nodeId: essayWordChanges.nodeId,
          order: essayWordChanges.id,
        })
        .from(essayWordChanges)
        .innerJoin(lists, eq(lists.id, essayWordChanges.essayId))
        .where(
          and(
            scope,
            eq(essayWordChanges.userId, user),
            eq(essayWordChanges.kind, "save"),
          ),
        )
        .orderBy(essayWordChanges.nodeId, desc(essayWordChanges.id)),
    ]);
    const nodes = activeOutline([...(snapshot?.nodes.values() ?? [])]);
    const byNode = Map.groupBy(
      snapshot?.citations ?? [],
      ({ nodeId }) => nodeId,
    );
    const previews = Object.fromEntries(
      nodes.flatMap((node) => {
        if (node.kind !== "paragraph" || !node.content.match(CITATION_MARKER)) {
          return [];
        }
        const citations = (byNode.get(node.id) ?? []).map(
          ({ id, ownText, defaultText }) => ({
            id,
            text: ownText ?? defaultText,
          }),
        );
        return [
          [
            node.id,
            paragraphText({ text: prosePreview(node.content), citations }),
          ],
        ];
      }),
    );
    const active = new Set<string>(nodes.map(({ id }) => id));
    const last = edits
      .sort((left, right) => right.order - left.order)
      .find(({ nodeId }) => nodeId !== null && active.has(nodeId));
    return {
      nodes: nodes.map(
        ({ position, removal, version, savedBy, updatedAt, ...node }) => node,
      ),
      lastEdited: NODE_ID.safeParse(last?.nodeId).data,
      previews,
    };
  });
}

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
    .where(and(eq(quests.id, address.questId), questOpenTo(user)))
    .for("key share");
  if (quest === undefined) {
    return false;
  }
  const [essay] = await tx
    .select({ id: lists.id })
    .from(lists)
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

async function placeNode(
  tx: Transaction,
  id: NodeId,
  siblings: readonly StoredNode[],
  { before, parentId }: Destination,
): Promise<void> {
  // Removed siblings keep a place in the order so Undo restores the branch
  // alongside its former neighbors, even after a later insert or move.
  const ids = siblings.map((node) => node.id);
  if (!ids.includes(id)) {
    await tx
      .update(outlineNodes)
      .set({ parentId, position: nextPosition(siblings) })
      .where(eq(outlineNodes.id, id));
    ids.push(id);
  }
  const position = moveBefore(outlineNodes.id, ids, id, before);
  if (position !== "missing" && position !== "unchanged") {
    await tx
      .update(outlineNodes)
      .set({ position })
      .where(inArray(outlineNodes.id, ids));
  }
}

function nextPosition(siblings: readonly StoredNode[]): number {
  return (siblings.at(-1)?.position ?? -1) + 1;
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
  const siblings = outlineChildren(rows);
  const visibleChildren = outlineChildren(
    rows.filter(({ removal }) => removal === null),
  );
  const visible = outlineBranch(visibleChildren, null);
  const active = new Map(visible.map((each) => [each.id, each]));

  if (change.kind === "add") {
    const place = insertion(visible, change);
    if (place === undefined) {
      return { kind: "destination" };
    }
    const { parentId } = place;
    const peers = siblings.get(parentId) ?? [];
    const before = afterNode(peers, change.after);
    let fields: Partial<typeof outlineNodes.$inferInsert>;
    if (change.node.kind === "topic") {
      fields = { name: change.node.name };
    } else {
      fields = { content: change.node.content, savedBy: user };
    }
    const [inserted] = await tx
      .insert(outlineNodes)
      .values({
        ...fields,
        essayId: address.essayId,
        parentId,
        position: nextPosition(peers),
        kind: change.node.kind,
        createdAt: at,
        updatedAt: at,
      })
      .returning({ id: outlineNodes.id });
    const id = NODE_ID.parse(inserted?.id);
    await placeNode(tx, id, peers, { before, parentId });
    await recordWords(
      write,
      "save",
      outlineWordChanges([{ ...change.node, id, parentId }]),
    );
    return { kind: "saved" };
  }

  if (change.kind === "undo") {
    const node = rows.find(({ id }) => id === change.id);
    if (
      node?.removal !== change.removal ||
      (node.parentId !== null && !active.has(node.parentId))
    ) {
      return { kind: "unavailable" };
    }
    await tx
      .update(outlineNodes)
      .set({
        removal: null,
        version: node.version + 1,
        savedBy: user,
        updatedAt: at,
      })
      .where(eq(outlineNodes.id, node.id));
    await recordWords(
      write,
      "restore",
      outlineWordChanges([node, ...outlineBranch(visibleChildren, node.id)]),
    );
    return { kind: "saved" };
  }

  const node = active.get(change.id);
  if (node === undefined) {
    return { kind: "unavailable" };
  }
  if (change.kind === "remove") {
    const removal = crypto.randomUUID();
    await tx
      .update(outlineNodes)
      .set({ removal, version: node.version + 1, savedBy: user, updatedAt: at })
      .where(eq(outlineNodes.id, node.id));
    await recordWords(
      write,
      "remove",
      outlineWordChanges(
        [node, ...outlineBranch(visibleChildren, node.id)],
        true,
      ),
    );
    return { kind: "saved", undo: { id: node.id, removal } };
  }
  if (change.kind === "rename") {
    if (node.kind !== "topic") {
      return { kind: "unavailable" };
    }
    await tx
      .update(outlineNodes)
      .set({ name: change.name, updatedAt: at })
      .where(eq(outlineNodes.id, node.id));
    return { kind: "saved" };
  }

  const { parentId, before } = change.to;
  if (
    parentId === node.id ||
    outlineBranch(visibleChildren, node.id).some(({ id }) => id === parentId)
  ) {
    return { kind: "cycle" };
  }
  if (
    (parentId !== null && active.get(parentId)?.kind !== "topic") ||
    (before !== undefined && active.get(before)?.parentId !== parentId)
  ) {
    return { kind: "destination" };
  }
  if (before !== node.id) {
    await placeNode(tx, node.id, siblings.get(parentId) ?? [], change.to);
  }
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
      .delete(lists)
      .where(essayScope(user, address))
      .returning({ id: lists.id }),
  );
  if (removed.length > 0) {
    expireReads({ quests: [address.questId] });
  }
  return removed.length > 0;
}

function activeOutline(rows: readonly StoredNode[]): StoredNode[] {
  return outlineBranch(
    outlineChildren(rows.filter(({ removal }) => removal === null)),
    null,
  );
}

function afterNode(
  siblings: readonly StoredNode[],
  anchor: NodeId | undefined,
): NodeId | undefined {
  if (anchor !== undefined) {
    return siblings[siblings.findIndex(({ id }) => id === anchor) + 1]?.id;
  }
  return undefined;
}

function paragraphView(
  node: StoredParagraph,
  topic: string | null,
  citations: readonly StoredCitation[],
): ParagraphView {
  return {
    id: node.id,
    topic,
    text: node.content,
    version: node.version,
    citations: citations
      .filter(({ id }) => node.content.includes(citationMarker(id)))
      .map(toCitation),
  };
}

// Where a new paragraph goes in essay order: after a node and its branch, at
// the end of a topic, or at the end of the essay.
function insertion(
  visible: readonly StoredNode[],
  {
    after,
    inside,
  }: {
    readonly after?: NodeId | undefined;
    readonly inside?: NodeId | undefined;
  },
): { readonly parentId: NodeId | null; readonly index: number } | undefined {
  const target = after ?? inside;
  if (target === undefined) {
    return { parentId: null, index: visible.length };
  }
  const index = visible.findIndex(({ id }) => id === target);
  const anchor = visible.at(index);
  if (
    index < 0 ||
    anchor === undefined ||
    (inside !== undefined && (after !== undefined || anchor.kind !== "topic"))
  ) {
    return undefined;
  }
  const descendants = outlineBranch(outlineChildren(visible), anchor.id);
  let { parentId } = anchor;
  if (inside !== undefined) {
    parentId = anchor.id;
  }
  return { parentId, index: index + descendants.length + 1 };
}

function previousInTopic(
  nodes: readonly StoredNode[],
  current: StoredParagraph,
): StoredParagraph | undefined {
  return nodes
    .slice(0, nodes.indexOf(current))
    .findLast(
      (node): node is StoredParagraph =>
        node.kind === "paragraph" && node.parentId === current.parentId,
    );
}

async function readEssaySnapshot(
  user: UserId,
  address: EssayAddress,
): Promise<
  | {
      readonly title: string;
      readonly nodes: ReadonlyMap<string, StoredNode>;
      readonly citations: readonly StoredCitation[];
    }
  | undefined
> {
  const rows = await getDb()
    .select({
      title: lists.name,
      node: outlineNodes,
      citation: essayCitations,
    })
    .from(lists)
    .leftJoin(
      outlineNodes,
      and(eq(outlineNodes.essayId, lists.id), isNull(outlineNodes.removal)),
    )
    .leftJoin(essayCitations, eq(essayCitations.nodeId, outlineNodes.id))
    .where(essayScope(user, address))
    .orderBy(outlineNodes.position);
  const [first] = rows;
  if (first === undefined) {
    return;
  }
  const byId = new Map<string, StoredNode>();
  const citations: StoredCitation[] = [];
  for (const { node, citation } of rows) {
    if (node !== null && !byId.has(node.id)) {
      byId.set(node.id, toNode(node));
    }
    if (citation !== null) {
      citations.push(citation);
    }
  }
  return { title: first.title, nodes: byId, citations };
}

async function readEssayExport(
  user: UserId,
  address: EssayAddress,
): Promise<EssayExport | undefined> {
  "use cache";
  keepQuestRead(user, address.questId);
  return await withAppErrors("readEssayExport", async () => {
    const snapshot = await readEssaySnapshot(user, address);
    if (snapshot === undefined) {
      return;
    }
    const citations = Map.groupBy(
      snapshot.citations.map((row) => ({
        ...toCitation(row),
        workKey: row.workKey,
        nodeId: row.nodeId,
      })),
      ({ nodeId }) => nodeId,
    );
    return flattenEssay(
      snapshot.title,
      [...snapshot.nodes.values()],
      citations,
    );
  });
}

async function readParagraphEditor(
  user: UserId,
  address: EssayAddress,
  target: ParagraphTarget,
): Promise<ParagraphEditorView | undefined> {
  "use cache";
  keepQuestRead(user, address.questId);
  return await withAppErrors("readParagraphEditor", async () => {
    const snapshot = await readEssaySnapshot(user, address);
    if (snapshot === undefined) {
      return;
    }
    const { nodes: byId, citations } = snapshot;
    const visible = activeOutline([...byId.values()]);
    const byParagraph = Map.groupBy(citations, ({ nodeId }) => nodeId);
    const paragraphs = visible.flatMap((node) => {
      if (node.kind !== "paragraph") {
        return [];
      }
      return [
        paragraphView(
          node,
          topicName(byId, node.parentId),
          byParagraph.get(node.id) ?? [],
        ),
      ];
    });
    const topics = visible.flatMap((node): OutlineNode[] => {
      if (node.kind !== "topic") {
        return [];
      }
      const { id, kind, parentId, name } = node;
      return [{ id, kind, parentId, name }];
    });
    const collections = await citationCollections(user, address.questId);
    const common = { paragraphs, collections, topics };
    if ("id" in target) {
      const node = byId.get(target.id);
      const index = paragraphs.findIndex(({ id }) => id === target.id);
      const current = paragraphs.at(index);
      if (node?.kind !== "paragraph" || index < 0 || current === undefined) {
        return;
      }
      return {
        ...common,
        index,
        current,
        topic: current.topic,
        topicId: node.parentId,
        canJoin: previousInTopic(visible, node) !== undefined,
      };
    }
    const place = insertion(visible, target);
    if (place === undefined) {
      return;
    }
    return {
      ...common,
      current: undefined,
      canJoin: false,
      index: visible
        .slice(0, place.index)
        .filter(({ kind }) => kind === "paragraph").length,
      topic: topicName(byId, place.parentId),
      topicId: place.parentId,
    };
  });
}

function topicName(
  nodes: ReadonlyMap<string, StoredNode>,
  parentId: NodeId | null,
): string | null {
  if (parentId !== null) {
    const parent = nodes.get(parentId);
    if (parent?.kind === "topic") {
      return parent.name;
    }
  }
  return null;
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
  topic: string | null,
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
      topic,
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
    throw new Error("The paragraph write returned a topic");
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

async function insertProse(
  { tx, user, at, address: { essayId } }: OutlineWrite,
  siblings: readonly StoredNode[],
  { parentId, before }: Destination,
  parts: readonly string[],
): Promise<StoredParagraph[]> {
  if (parts.length === 0) {
    return [];
  }
  const sibling = siblings.find(({ id }) => id === before);
  const position = sibling?.position ?? nextPosition(siblings);
  if (sibling !== undefined) {
    let sameParent = isNull(outlineNodes.parentId);
    if (parentId !== null) {
      sameParent = eq(outlineNodes.parentId, parentId);
    }
    await tx
      .update(outlineNodes)
      .set({ position: sql`${outlineNodes.position} + ${parts.length}` })
      .where(
        and(
          eq(outlineNodes.essayId, essayId),
          sameParent,
          gte(outlineNodes.position, position),
        ),
      );
  }
  const rows = await tx
    .insert(outlineNodes)
    .values(
      parts.map((content, index): typeof outlineNodes.$inferInsert => ({
        essayId,
        parentId,
        position: position + index,
        kind: "paragraph",
        content,
        savedBy: user,
        createdAt: at,
        updatedAt: at,
      })),
    )
    .returning();
  return rows
    .map(storedParagraph)
    .sort((left, right) => left.position - right.position);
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
  const { tx, user, address, at } = write;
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
      return paragraphConflict(tx, node, topicName(byId, parentId));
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
    first = previousInTopic(visible, existing);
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
    await tx
      .update(outlineNodes)
      .set({
        removal: crypto.randomUUID(),
        version: removed.version + 1,
        savedBy: user,
        updatedAt: at,
      })
      .where(eq(outlineNodes.id, removed.id));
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

  const siblings = outlineChildren(rows).get(parentId) ?? [];
  const before = afterNode(siblings, first?.id ?? change.after);
  let revised: StoredParagraph | undefined;
  if (first === undefined) {
    rest = [text, ...rest];
  } else {
    revised = await reviseProse(write, first, text);
  }
  const inserted = await insertProse(
    write,
    siblings,
    { parentId, before },
    rest,
  );
  let written = inserted;
  if (revised !== undefined) {
    written = [revised, ...inserted];
  }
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

  const peers = siblings.map((node) => {
    if (node.id === current.id) {
      return current;
    }
    return node;
  });
  const beforeIndex = peers.findIndex(({ id }) => id === before);
  let insertIndex = peers.length;
  if (beforeIndex >= 0) {
    insertIndex = beforeIndex;
  }
  peers.splice(insertIndex, 0, ...inserted);
  const removedId = removed?.id;
  const ordered = new Map(
    outlineChildren(
      rows.filter(({ id, removal }) => id !== removedId && removal === null),
    ),
  );
  ordered.set(
    parentId,
    peers.filter(({ removal, id }) => removal === null && id !== removedId),
  );
  const active = outlineBranch(ordered, null);
  return editorPosition(
    active,
    active.findIndex(({ id }) => id === current.id),
    paragraphView(
      current,
      topicName(byId, parentId),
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

export type { EssayAddress, EssayOutline, OutlineResult };
export {
  changeOutline,
  readEssayExport,
  readEssayOutline,
  readEssaySummary,
  readParagraphEditor,
  removeEssay,
  saveParagraph,
};
