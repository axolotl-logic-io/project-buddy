import type { Route } from "next";
import { z } from "zod";
import {
  CITATION_CHANGE,
  type Citation,
  type CitationCollection,
  type CitationText,
} from "./citation.ts";
import type { EssayAddress } from "./essay-store.ts";
import {
  CITATION_MARKER,
  NODE_ID,
  type NodeId,
  type OutlineNode,
  PARAGRAPH_TEXT,
} from "./outline.ts";

// A new paragraph goes after a node, at the end of a topic (inside), or at
// the end of the essay.
type ParagraphTarget =
  | { readonly id: NodeId }
  | {
      readonly after?: NodeId | undefined;
      readonly inside?: NodeId | undefined;
    };

function parseParagraphTarget(
  paragraph: unknown,
  after: unknown,
  inside: unknown,
): ParagraphTarget | undefined {
  if (paragraph === "new") {
    const anchor = NODE_ID.safeParse(after).data;
    const topic = NODE_ID.safeParse(inside).data;
    if (
      (after === undefined || anchor !== undefined) &&
      (inside === undefined || topic !== undefined) &&
      (anchor === undefined || topic === undefined)
    ) {
      return { after: anchor, inside: topic };
    }
    return undefined;
  }
  const id = NODE_ID.safeParse(paragraph).data;
  if (id !== undefined) {
    return { id };
  }
  return undefined;
}

const PARAGRAPH_WRITE = z.intersection(
  z.union([
    z.object({
      id: NODE_ID,
      version: z.number().int().nonnegative(),
      after: z.undefined().optional(),
    }),
    z.object({
      id: z.undefined().optional(),
      after: NODE_ID.optional(),
      inside: NODE_ID.optional(),
    }),
  ]),
  z.object({
    text: z.string(),
    join: z.boolean().optional(),
    citations: CITATION_CHANGE.array().optional(),
  }),
);
type ParagraphWrite = z.infer<typeof PARAGRAPH_WRITE>;

interface ParagraphView {
  readonly id: NodeId;
  readonly topic: string | null;
  readonly text: string;
  readonly version: number;
  readonly citations: readonly Citation[];
}

interface ParagraphEditorView {
  readonly paragraphs: readonly ParagraphView[];
  readonly index: number;
  readonly current: ParagraphView | undefined;
  readonly topic: string | null;
  // The paragraph's topic, or the root, and every topic it can move to.
  readonly topicId: NodeId | null;
  readonly topics: readonly OutlineNode[];
  readonly canJoin: boolean;
  readonly collections: readonly CitationCollection[];
}

interface ParagraphConflict {
  readonly kind: "conflict";
  readonly latest: ParagraphView | undefined;
  readonly version: number;
  readonly savedBy: string | null;
  readonly savedAt: Date;
}

type ParagraphResult =
  | {
      readonly kind: "saved";
      readonly current: ParagraphView | undefined;
      readonly previous: NodeId | undefined;
      readonly next: NodeId | undefined;
    }
  | ParagraphConflict
  | { readonly kind: "unavailable" | "invalid" | "reference-unavailable" };

const LINE_END = /\r\n?/gu;
const BLANK_LINE = /\n[^\S\n]*\n\s*/u;

function splitParagraphs(text: string): string[] | undefined {
  const paragraphs = text
    .replace(LINE_END, "\n")
    .split(BLANK_LINE)
    .map((part) => part.trim())
    .filter(Boolean);
  return PARAGRAPH_TEXT.array().safeParse(paragraphs).data;
}

function citationParts(
  text: string,
  citations: readonly CitationText[],
): { readonly text: string; readonly marker?: string }[] {
  const labels = new Map(citations.map(({ id, text: label }) => [id, label]));
  const parts: { text: string; marker?: string }[] = [];
  let start = 0;
  for (const match of text.matchAll(CITATION_MARKER)) {
    const { 0: marker, index } = match;
    const label = labels.get(marker.slice(1, -1).toLowerCase()) ?? "…";
    parts.push(
      { text: text.slice(start, index) },
      { text: `[${label}]`, marker },
    );
    start = index + marker.length;
  }
  parts.push({ text: text.slice(start) });
  return parts;
}

function paragraphText(paragraph: {
  readonly text: string;
  readonly citations: readonly CitationText[];
}): string {
  return citationParts(paragraph.text, paragraph.citations)
    .map(({ text }) => text)
    .join("");
}

function essayPath({ questId, essayId }: EssayAddress): Route {
  return `/quests/${questId}?section=${essayId}`;
}

function essayExportPath({ questId, essayId }: EssayAddress): Route {
  return `/quests/${questId}?section=${essayId}&export=1`;
}

function paragraphPath(
  { questId, essayId }: EssayAddress,
  target: ParagraphTarget,
): Route {
  if ("id" in target) {
    return `/quests/${questId}?section=${essayId}&paragraph=${target.id}`;
  }
  if (target.after !== undefined) {
    return `/quests/${questId}?section=${essayId}&paragraph=new&after=${target.after}`;
  }
  if (target.inside !== undefined) {
    return `/quests/${questId}?section=${essayId}&paragraph=new&inside=${target.inside}`;
  }
  return `/quests/${questId}?section=${essayId}&paragraph=new`;
}

export type {
  ParagraphConflict,
  ParagraphEditorView,
  ParagraphResult,
  ParagraphTarget,
  ParagraphView,
  ParagraphWrite,
};
export {
  citationParts,
  essayExportPath,
  essayPath,
  PARAGRAPH_WRITE,
  paragraphPath,
  paragraphText,
  parseParagraphTarget,
  splitParagraphs,
};
