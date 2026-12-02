import { inWorksCitedOrder } from "@/zotero/works-cited.ts";
import type { WorksCitedEntry } from "@/zotero/zotero.ts";
import type { Citation } from "./citation.ts";
import {
  CITATION_MARKER,
  type NodeId,
  type OutlineNode,
  outlineBranch,
  outlineChildren,
} from "./outline.ts";

type ExportCitation = Pick<
  Citation,
  "id" | "ownText" | "defaultText" | "entry" | "href"
> & {
  readonly workKey: string | null;
};

type EssayBlock =
  | {
      readonly id: NodeId;
      readonly kind: "section";
      readonly depth: number;
      readonly text: string;
    }
  | { readonly id: NodeId; readonly kind: "paragraph"; readonly text: string };

interface EssayExport {
  readonly title: string;
  readonly body: readonly EssayBlock[];
  readonly omitted: readonly string[];
  readonly worksCited: readonly {
    readonly key: string;
    readonly entry: WorksCitedEntry;
  }[];
}

const SENTENCE_END = /[.!?]+["'’”»›)\]}]*$/u;

function exportParagraph(
  source: string,
  citations: readonly ExportCitation[],
  cite: (citation: ExportCitation) => void,
): string {
  const byId = new Map(citations.map((citation) => [citation.id, citation]));
  const chunks: string[] = [];
  let prose = "";
  let group: string[] = [];
  let start = 0;

  function flush(): void {
    if (group.length === 0) {
      return;
    }
    const trimmed = prose.trimEnd();
    const end = trimmed.match(SENTENCE_END)?.[0] ?? "";
    const before = trimmed.slice(0, trimmed.length - end.length).trimEnd();
    if (before !== "") {
      chunks.push(before, " ");
    }
    chunks.push(`(${group.join("; ")})`, end);
    prose = "";
    group = [];
  }

  for (const { 0: marker, index } of source.matchAll(CITATION_MARKER)) {
    const between = source.slice(start, index);
    start = index + marker.length;
    if (between.trim() !== "") {
      flush();
    }
    prose += between;
    const citation = byId.get(marker.slice(1, -1).toLowerCase());
    if (citation !== undefined) {
      group.push((citation.ownText ?? citation.defaultText).trim());
      cite(citation);
    }
  }
  if (group.length === 0) {
    chunks.push(prose);
  } else {
    flush();
  }
  chunks.push(source.slice(start));
  return chunks.join("").trim();
}

function workIdentity({ workKey, href, entry }: ExportCitation): string {
  if (workKey !== null) {
    return `work:${workKey}`;
  }
  if (href !== null) {
    return `href:${href}`;
  }
  return `entry:${JSON.stringify(entry.map(({ text, italic }) => [text, italic]))}`;
}

function flattenEssay(
  title: string,
  nodes: readonly OutlineNode[],
  citations: ReadonlyMap<string, readonly ExportCitation[]>,
): EssayExport {
  const outline = outlineBranch(outlineChildren(nodes), null);
  const written = new Set<NodeId>();
  for (const node of outline.toReversed()) {
    if (
      node.parentId !== null &&
      (node.kind === "paragraph" || written.has(node.id))
    ) {
      written.add(node.parentId);
    }
  }

  const omitted: string[] = [];
  const body: EssayBlock[] = [];
  const depths = new Map<NodeId, number>();
  const cited: ExportCitation[] = [];
  for (const node of outline) {
    if (node.kind === "paragraph") {
      body.push({
        id: node.id,
        kind: "paragraph",
        text: exportParagraph(
          node.content,
          citations.get(node.id) ?? [],
          (citation) => {
            cited.push(citation);
          },
        ),
      });
    } else if (written.has(node.id)) {
      let depth = 1;
      if (node.parentId !== null) {
        depth += depths.get(node.parentId) ?? 0;
      }
      depths.set(node.id, depth);
      body.push({ id: node.id, kind: "section", depth, text: node.name });
    } else {
      omitted.push(node.name);
    }
  }

  // Older snapshots can match an identified work by their stored Zotero link.
  const keysByHref = new Map<string, string>();
  for (const citation of cited) {
    if (citation.href !== null && citation.workKey !== null) {
      keysByHref.set(citation.href, workIdentity(citation));
    }
  }
  const works = new Map<string, WorksCitedEntry>();
  for (const citation of cited) {
    let key = workIdentity(citation);
    if (citation.workKey === null && citation.href !== null) {
      key = keysByHref.get(citation.href) ?? key;
    }
    if (!works.has(key)) {
      works.set(key, citation.entry);
    }
  }
  return {
    title,
    body,
    omitted,
    worksCited: inWorksCitedOrder(
      Array.from(works, ([key, entry]) => ({ key, entry })),
    ),
  };
}

export type { EssayExport, ExportCitation };
export { flattenEssay };
