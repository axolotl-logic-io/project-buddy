import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { keepGrimoireRead } from "@/server/infrastructure/db/grimoire-read-cache.ts";
import { passageOpenTo } from "@/server/infrastructure/db/owner-scope.ts";
import {
  essayCitations,
  essayWordChanges,
  outlineNodes,
} from "@/server/infrastructure/db/tables/essays.ts";
import { passages } from "@/server/infrastructure/db/tables/passages.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import {
  citationCollections,
  type StoredCitation,
  toCitation,
} from "@/server/reads/essays/citation-reads.ts";
import type { EssayAddress } from "@/shared/contracts/essays/essay-address.ts";
import type { EssayOutline } from "@/shared/contracts/essays/essay-outline.ts";
import { citationMarker } from "@/shared/domain/essays/citation.ts";
import {
  type EssayExport,
  flattenEssay,
} from "@/shared/domain/essays/essay-export.ts";
import {
  CITATION_MARKER,
  CONTENT,
  NODE_ID,
  type NodeId,
  type OutlineNode,
  outlineBranch,
  outlineChildren,
  outlineSummary,
  prosePreview,
} from "@/shared/domain/essays/outline.ts";
import type { GrimoireId, UserId } from "@/shared/domain/ids.ts";
import type { PassageId } from "@/shared/domain/passages/passage.ts";
import {
  type ParagraphEditorView,
  type ParagraphTarget,
  type ParagraphView,
  paragraphText,
} from "@/shared/presentation/essays/paragraph.ts";

// The essay at address, when it is open to user.
function essayScope(
  user: UserId,
  { questId, essayId }: EssayAddress,
): ReturnType<typeof and> {
  return and(
    eq(passages.questId, questId),
    eq(passages.id, essayId),
    eq(passages.type, "essay"),
    passageOpenTo(user),
  );
}

type Row = typeof outlineNodes.$inferSelect;
type StoredNode = OutlineNode &
  Pick<Row, "position" | "removal" | "version" | "savedBy" | "updatedAt">;
type StoredParagraph = Extract<StoredNode, { kind: "paragraph" }>;

function outlineNode(
  row: Pick<Row, "id" | "parentId" | "kind" | "name" | "content">,
): OutlineNode {
  const { kind: storedKind } = row;
  // Existing rows store sections under the original kind.
  let kind: OutlineNode["kind"] = "section";
  if (storedKind !== "topic") {
    kind = storedKind;
  }
  return {
    ...CONTENT.parse({ ...row, kind }),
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
  questId: GrimoireId,
  essayId: PassageId,
): Promise<ReturnType<typeof outlineSummary>> {
  "use cache";
  keepGrimoireRead(user, questId);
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
      .innerJoin(passages, eq(passages.id, outlineNodes.essayId))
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
  questId: GrimoireId,
  essayId: PassageId,
): Promise<EssayOutline> {
  "use cache";
  keepGrimoireRead(user, questId);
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
        .innerJoin(passages, eq(passages.id, essayWordChanges.essayId))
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
      wordGoal: snapshot?.wordGoal ?? null,
      previews,
    };
  });
}

function activeOutline(rows: readonly StoredNode[]): StoredNode[] {
  return outlineBranch(
    outlineChildren(rows.filter(({ removal }) => removal === null)),
    null,
  );
}

function paragraphView(
  node: StoredParagraph,
  section: string | null,
  citations: readonly StoredCitation[],
): ParagraphView {
  return {
    id: node.id,
    section,
    text: node.content,
    version: node.version,
    citations: citations
      .filter(({ id }) => node.content.includes(citationMarker(id)))
      .map(toCitation),
  };
}

// Where a new paragraph goes in essay order: after a node and its branch, at
// the end of a section, or at the end of the essay.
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
    (inside !== undefined && (after !== undefined || anchor.kind !== "section"))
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

function previousInSection(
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
      readonly wordGoal: number | null;
      readonly nodes: ReadonlyMap<string, StoredNode>;
      readonly citations: readonly StoredCitation[];
    }
  | undefined
> {
  const rows = await getDb()
    .select({
      title: passages.name,
      wordGoal: passages.essayWordGoal,
      node: outlineNodes,
      citation: essayCitations,
    })
    .from(passages)
    .leftJoin(
      outlineNodes,
      and(eq(outlineNodes.essayId, passages.id), isNull(outlineNodes.removal)),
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
  return {
    title: first.title,
    wordGoal: first.wordGoal,
    nodes: byId,
    citations,
  };
}

async function readEssayExport(
  user: UserId,
  address: EssayAddress,
): Promise<EssayExport | undefined> {
  "use cache";
  keepGrimoireRead(user, address.questId);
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
  keepGrimoireRead(user, address.questId);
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
          sectionName(byId, node.parentId),
          byParagraph.get(node.id) ?? [],
        ),
      ];
    });
    const sections = visible.flatMap((node): OutlineNode[] => {
      if (node.kind !== "section") {
        return [];
      }
      const { id, kind, parentId, name } = node;
      return [{ id, kind, parentId, name }];
    });
    const collections = await citationCollections(user, address.questId);
    const common = { paragraphs, collections, sections };
    if ("id" in target) {
      const node = byId.get(target.id);
      const index = paragraphs.findIndex(({ id }) => id === target.id);
      const current = paragraphs[index];
      if (node?.kind !== "paragraph" || current === undefined) {
        return;
      }
      return {
        ...common,
        index,
        current,
        section: current.section,
        sectionId: node.parentId,
        canJoin: previousInSection(visible, node) !== undefined,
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
      section: sectionName(byId, place.parentId),
      sectionId: place.parentId,
    };
  });
}

function sectionName(
  nodes: ReadonlyMap<string, StoredNode>,
  parentId: NodeId | null,
): string | null {
  if (parentId !== null) {
    const parent = nodes.get(parentId);
    if (parent?.kind === "section") {
      return parent.name;
    }
  }
  return null;
}

export type { Row, StoredNode, StoredParagraph };
export {
  activeOutline,
  essayScope,
  insertion,
  paragraphView,
  previousInSection,
  readEssayExport,
  readEssayOutline,
  readEssaySummary,
  readParagraphEditor,
  sectionName,
  toNode,
};
