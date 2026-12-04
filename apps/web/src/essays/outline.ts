import { z } from "zod";
import { LIST_WORD } from "@/lists/list.ts";

const NODE_ID = z.guid().toLowerCase().brand<"OutlineNodeId">();
type NodeId = z.infer<typeof NODE_ID>;
const PARAGRAPH_MAX = 10_000;
const PARAGRAPH_TEXT = z
  .string()
  .trim()
  .min(1)
  .refine(
    (text) =>
      text.length <= PARAGRAPH_MAX || Array.from(text).length <= PARAGRAPH_MAX,
  );
const CONTENT = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("topic"), name: LIST_WORD }),
  z.object({ kind: z.literal("paragraph"), content: PARAGRAPH_TEXT }),
]);
type NodeContent = z.infer<typeof CONTENT>;

type OutlineNode = NodeContent & {
  readonly id: NodeId;
  readonly parentId: NodeId | null;
};

const DESTINATION = z.object({
  parentId: NODE_ID.nullable(),
  before: NODE_ID.optional(),
});
type Destination = z.infer<typeof DESTINATION>;

const OUTLINE_CHANGE = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("add"),
    node: CONTENT,
    // A new node goes after a node, at the end of a topic, or at the end
    // of the essay when neither is given.
    after: NODE_ID.optional(),
    inside: NODE_ID.optional(),
  }),
  z.object({ kind: z.literal("rename"), id: NODE_ID, name: LIST_WORD }),
  z.object({ kind: z.literal("move"), id: NODE_ID, to: DESTINATION }),
  z.object({ kind: z.literal("remove"), id: NODE_ID }),
  z.object({ kind: z.literal("undo"), id: NODE_ID, removal: z.guid() }),
]);
type OutlineChange = z.infer<typeof OUTLINE_CHANGE>;

const CITATION_MARKER =
  /\uFFFC[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\uFFFC/giu;
const WORD =
  /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’-][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu;
const PREVIEW_WORDS = 9;
const SPACE = /\s+/u;

function prose(content: string): string {
  return content.replace(CITATION_MARKER, " ");
}

function wordCount(content: string): number {
  return prose(content).match(WORD)?.length ?? 0;
}

function nodeLabel(node: OutlineNode): string {
  if (node.kind === "topic") {
    return node.name;
  }
  return prosePreview(prose(node.content));
}

function prosePreview(text: string): string {
  const words = text.trim().split(SPACE);
  const start = words.slice(0, PREVIEW_WORDS).join(" ");
  if (words.length > PREVIEW_WORDS) {
    return `${start}…`;
  }
  return start;
}

// Index the ordered outline by parent. Rows with an unreachable parent
// (including descendants of a removed topic) stay out of the outline.
function outlineChildren<T extends { readonly parentId: NodeId | null }>(
  nodes: readonly T[],
): ReadonlyMap<NodeId | null, readonly T[]> {
  return Map.groupBy(nodes, ({ parentId }) => parentId);
}

function outlineBranch<T extends { readonly id: NodeId }>(
  children: ReadonlyMap<NodeId | null, readonly T[]>,
  parentId: NodeId | null,
): T[] {
  const branch: T[] = [];
  const pending = [...(children.get(parentId) ?? [])].reverse();
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    branch.push(node);
    const inside = children.get(node.id) ?? [];
    for (let index = inside.length - 1; index >= 0; index -= 1) {
      const child = inside[index];
      if (child !== undefined) {
        pending.push(child);
      }
    }
  }
  return branch;
}

function outlineSummary(nodes: readonly OutlineNode[]): {
  readonly words: number;
  readonly paragraphs: number;
  readonly topics: readonly string[];
} {
  let words = 0;
  let paragraphs = 0;
  const topics: string[] = [];
  for (const node of nodes) {
    if (node.kind === "paragraph") {
      words += wordCount(node.content);
      paragraphs += 1;
    } else if (node.parentId === null) {
      topics.push(node.name);
    }
  }
  return { words, paragraphs, topics };
}

export type { Destination, NodeId, OutlineChange, OutlineNode };
export {
  CITATION_MARKER,
  CONTENT,
  NODE_ID,
  nodeLabel,
  OUTLINE_CHANGE,
  outlineBranch,
  outlineChildren,
  outlineSummary,
  PARAGRAPH_MAX,
  PARAGRAPH_TEXT,
  prosePreview,
  wordCount,
};
