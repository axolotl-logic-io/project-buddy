import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { listOpenTo } from "@/accounts/owner-scope.ts";
import { lockAccountForWrite } from "@/accounts/users-store.ts";
import { getDb, inTransaction, type Transaction } from "@/db/client.ts";
import { moveBefore } from "@/db/move-before.ts";
import { expireReads } from "@/db/read-cache.ts";
import { essayWordChanges, outlineNodes } from "@/db/tables/essays.ts";
import { lists } from "@/db/tables/lists.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import type { QuestId, UserId } from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";
import { keepQuestRead } from "@/quests/quest-reads.ts";
import {
  CONTENT,
  type Destination,
  NODE_ID,
  type NodeId,
  type OutlineChange,
  type OutlineNode,
  outlineBranch,
  outlineChildren,
  wordCount,
} from "./outline.ts";

interface EssayAddress {
  readonly questId: QuestId;
  readonly essayId: ListId;
}

interface EssayOutline {
  readonly nodes: readonly OutlineNode[];
  readonly lastEdited: NodeId | undefined;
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
type StoredNode = OutlineNode & Pick<Row, "position" | "removal">;

function toNode(row: Row): StoredNode {
  return {
    ...CONTENT.parse(row),
    id: NODE_ID.parse(row.id),
    parentId: NODE_ID.nullable().parse(row.parentId),
    position: row.position,
    removal: row.removal,
  };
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
    const [rows, edits] = await Promise.all([
      db
        .select({ node: outlineNodes })
        .from(outlineNodes)
        .innerJoin(lists, eq(lists.id, outlineNodes.essayId))
        .where(and(scope, isNull(outlineNodes.removal)))
        .orderBy(outlineNodes.position),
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
    const nodes = outlineBranch(
      outlineChildren(rows.map(({ node }) => toNode(node))),
      null,
    );
    const active = new Set<string>(nodes.map(({ id }) => id));
    const last = edits
      .sort((left, right) => right.order - left.order)
      .find(({ nodeId }) => nodeId !== null && active.has(nodeId));
    return { nodes, lastEdited: NODE_ID.safeParse(last?.nodeId).data };
  });
}

// All outline writes take this lock before reading or changing nodes. A
// paragraph editor can use the same lock for split, join and save.
async function lockEssay(
  tx: Transaction,
  user: UserId,
  address: EssayAddress,
): Promise<boolean> {
  if (!(await lockAccountForWrite(tx, user))) {
    return false;
  }
  const [essay] = await tx
    .select({ id: lists.id })
    .from(lists)
    .where(essayScope(user, address))
    .for("update");
  return essay !== undefined;
}

interface OutlineWrite {
  readonly tx: Transaction;
  readonly address: EssayAddress;
  readonly user: UserId;
  readonly at: Date;
}

async function recordWords(
  { tx, address: { essayId }, user, at }: OutlineWrite,
  kind: (typeof essayWordChanges.$inferInsert)["kind"],
  nodes: readonly OutlineNode[],
): Promise<void> {
  const changes = nodes.flatMap((node) => {
    if (node.kind !== "paragraph") {
      return [];
    }
    const words = wordCount(node.content);
    let wordsBefore = 0;
    let wordsAfter = words;
    if (kind === "remove") {
      wordsBefore = words;
      wordsAfter = 0;
    }
    return [
      {
        essayId,
        nodeId: node.id,
        userId: user,
        at,
        kind,
        wordsBefore,
        wordsAfter,
      },
    ];
  });
  if (changes.length > 0) {
    await tx.insert(essayWordChanges).values(changes);
  }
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
  if (!(await lockEssay(tx, user, address))) {
    return { kind: "unavailable" };
  }
  const stored = await tx
    .select()
    .from(outlineNodes)
    .where(eq(outlineNodes.essayId, address.essayId))
    .orderBy(outlineNodes.position);
  const rows = stored.map(toNode);
  const siblings = outlineChildren(rows);
  const visibleChildren = outlineChildren(
    rows.filter(({ removal }) => removal === null),
  );
  const visible = outlineBranch(visibleChildren, null);
  const active = new Map(visible.map((each) => [each.id, each]));

  if (change.kind === "add") {
    let parentId: NodeId | null = null;
    let before: NodeId | undefined;
    if (change.after !== undefined) {
      const anchor = active.get(change.after);
      if (anchor === undefined) {
        return { kind: "destination" };
      }
      ({ parentId } = anchor);
      const peers = siblings.get(parentId) ?? [];
      before = peers[peers.indexOf(anchor) + 1]?.id;
    }
    const peers = siblings.get(parentId) ?? [];
    let fields: Partial<typeof outlineNodes.$inferInsert>;
    if (change.node.kind === "section") {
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
    await recordWords(write, "save", [{ ...change.node, id, parentId }]);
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
      .set({ removal: null })
      .where(eq(outlineNodes.id, node.id));
    await recordWords(write, "restore", [
      node,
      ...outlineBranch(visibleChildren, node.id),
    ]);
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
      .set({ removal })
      .where(eq(outlineNodes.id, node.id));
    await recordWords(write, "remove", [
      node,
      ...outlineBranch(visibleChildren, node.id),
    ]);
    return { kind: "saved", undo: { id: node.id, removal } };
  }
  if (change.kind === "rename") {
    if (node.kind !== "section") {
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
    (parentId !== null && active.get(parentId)?.kind !== "section") ||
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
    expireReads({ quests: [address.questId] });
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

export type { EssayAddress, EssayOutline, OutlineResult };
export { changeOutline, lockEssay, readEssayOutline, removeEssay };
