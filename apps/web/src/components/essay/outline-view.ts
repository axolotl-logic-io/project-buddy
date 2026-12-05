import {
  type Destination,
  type NodeId,
  type OutlineNode,
  outlineBranch,
  outlineChildren,
} from "@/essays/outline.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";

// What the page says when the server refuses an outline change.
const OUTLINE_PROBLEMS: Readonly<
  Record<"unavailable" | "destination" | "cycle" | "invalid", string>
> = {
  unavailable: COPY.unavailable,
  destination: COPY.destinationMissing,
  cycle: COPY.cycle,
  invalid: COPY.invalid,
};

type OutlineDialogMode =
  | {
      readonly kind: "topic";
      readonly after?: NodeId | undefined;
      readonly inside?: NodeId | undefined;
    }
  | { readonly kind: "rename" | "move"; readonly node: OutlineNode };

const TOPIC_DROP_START = 0.25;
const TOPIC_DROP_END = 0.75;
const ROW_MIDPOINT = 0.5;

interface OutlineRow {
  readonly node: OutlineNode;
  readonly depth: number;
  readonly count: number;
}

function outlineRows(
  nodes: readonly OutlineNode[],
  folded: ReadonlySet<string>,
): OutlineRow[] {
  const counts = new Map<NodeId | null, number>();
  for (const node of [...nodes].reverse()) {
    let count = counts.get(node.id) ?? 0;
    if (node.kind === "paragraph") {
      count = 1;
    }
    counts.set(node.id, count);
    counts.set(node.parentId, (counts.get(node.parentId) ?? 0) + count);
  }
  const depths = new Map<NodeId | null, number>([[null, -1]]);
  const rows: OutlineRow[] = [];
  for (const node of nodes) {
    const parentDepth = depths.get(node.parentId);
    if (parentDepth !== undefined) {
      const depth = parentDepth + 1;
      rows.push({ node, depth, count: counts.get(node.id) ?? 0 });
      if (!folded.has(node.id)) {
        depths.set(node.id, depth);
      }
    }
  }
  return rows;
}

function siblingMove(
  nodes: readonly OutlineNode[],
  node: OutlineNode,
  direction: "up" | "down",
): Destination | undefined {
  const siblings = nodes.filter(({ parentId }) => parentId === node.parentId);
  const index = siblings.indexOf(node);
  if (direction === "up" && index > 0) {
    return { parentId: node.parentId, before: siblings[index - 1]?.id };
  }
  if (direction === "down" && index < siblings.length - 1) {
    return { parentId: node.parentId, before: siblings[index + 2]?.id };
  }
  return undefined;
}

function dropDestination(
  nodes: readonly OutlineNode[],
  target: OutlineNode,
  fraction: number,
): Destination {
  if (
    target.kind === "topic" &&
    fraction >= TOPIC_DROP_START &&
    fraction <= TOPIC_DROP_END
  ) {
    return { parentId: target.id };
  }
  if (fraction < ROW_MIDPOINT) {
    return { parentId: target.parentId, before: target.id };
  }
  const siblings = nodes.filter(({ parentId }) => parentId === target.parentId);
  return {
    parentId: target.parentId,
    before: siblings[siblings.indexOf(target) + 1]?.id,
  };
}

function movePreview(
  nodes: readonly OutlineNode[],
  id: NodeId,
  to: Destination,
): readonly OutlineNode[] {
  const node = nodes.find((each) => each.id === id);
  if (node === undefined || to.before === id) {
    return nodes;
  }
  const rest = nodes.filter((each) => each.id !== id);
  let index = rest.findIndex((each) => each.id === to.before);
  if (index < 0) {
    index = rest.length;
  }
  rest.splice(index, 0, { ...node, parentId: to.parentId });
  const ordered = outlineBranch(outlineChildren(rest), null);
  if (ordered.length !== nodes.length) {
    return nodes;
  }
  return ordered;
}

export type { OutlineDialogMode, OutlineRow };
export {
  dropDestination,
  movePreview,
  OUTLINE_PROBLEMS,
  outlineRows,
  siblingMove,
};
