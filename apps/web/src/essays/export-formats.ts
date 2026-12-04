import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { plainText } from "@/zotero/works-cited.ts";
import type { EntryRun } from "@/zotero/zotero.ts";
import type { EssayExport } from "./essay-export.ts";

interface ExportBlock {
  readonly key: string;
  readonly kind: "title" | "section" | "paragraph" | "works-cited" | "entry";
  readonly depth: number;
  readonly runs: readonly EntryRun[];
}

function exportBlocks(essay: EssayExport, headings: boolean): ExportBlock[] {
  const blocks: ExportBlock[] = [];
  function add(
    key: string,
    kind: ExportBlock["kind"],
    text: string,
    depth = 0,
  ): void {
    blocks.push({ key, kind, depth, runs: [{ text, italic: false }] });
  }
  add("title", "title", essay.title);
  for (const block of essay.body) {
    if (block.kind === "paragraph") {
      add(block.id, block.kind, block.text);
    } else if (headings) {
      add(block.id, block.kind, block.text, block.depth);
    }
  }
  if (essay.worksCited.length > 0) {
    add("works-cited", "works-cited", ESSAY_COPY.worksCited);
    for (const { key, entry } of essay.worksCited) {
      blocks.push({ key, kind: "entry", depth: 0, runs: entry });
    }
  }
  return blocks;
}

const UNSAFE_FILENAME = /[^\p{L}\p{M}\p{N}]+/gu;
const EDGE_DASHES = /^-+|-+$/gu;
const DEVICE_NAME = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])$/iu;

function exportFilename(title: string, extension: "md" | "docx"): string {
  const name = Array.from(title.normalize("NFC").toLowerCase())
    .slice(0, 60)
    .join("")
    .replace(UNSAFE_FILENAME, "-")
    .replace(EDGE_DASHES, "");
  if (name === "" || DEVICE_NAME.test(name)) {
    return `essay.${extension}`;
  }
  return `${name}.${extension}`;
}

function exportPlain(blocks: readonly ExportBlock[]): string {
  return blocks
    .map(({ depth, runs }) => `${"  ".repeat(depth)}${plainText(runs)}`)
    .join("\n\n");
}

const MARKDOWN_INLINE =
  /[\\`*_[\]<>~|#]|&(?=(?:#x[\da-f]+|#\d+|[a-z][a-z0-9]+);)/giu;
const MARKDOWN_LIST =
  /^(?<indent>[ \t]*)(?<number>\d+)(?<mark>[.)])(?=[ \t])/gmu;
const MARKDOWN_RULE =
  /^(?<indent>[ \t]*)(?<mark>[+=-])(?=[ \t]|$|[-=]+[ \t]*$)/gmu;
const MARKDOWN_LINE = /\r?\n/gu;
const MARKDOWN_MAX_HEADING = 6;
const LEADING_SPACES = /^[ \t]+/u;
const TRAILING_SPACES = /[ \t]+$/u;

function markdownText(text: string): string {
  return text.replace(MARKDOWN_INLINE, "\\$&");
}

function markdownRun({ text, italic }: EntryRun): string {
  if (!italic || text.trim() === "") {
    return markdownText(text);
  }
  const leading = text.match(LEADING_SPACES)?.[0] ?? "";
  const trailing = text.match(TRAILING_SPACES)?.[0] ?? "";
  return `${leading}*${markdownText(text.trim())}*${trailing}`;
}

function exportMarkdown(blocks: readonly ExportBlock[]): string {
  return `${blocks
    .map(({ kind, depth, runs }) => {
      const text = runs.map(markdownRun).join("");
      if (kind === "title") {
        return `# ${text}`;
      }
      if (kind === "section" || kind === "works-cited") {
        return `${"#".repeat(Math.min(MARKDOWN_MAX_HEADING, Math.max(2, depth + 1)))} ${text}`;
      }
      return text
        .replace(MARKDOWN_LIST, "$1$2\\$3")
        .replace(MARKDOWN_RULE, "$1\\$2")
        .replace(MARKDOWN_LINE, "  \n");
    })
    .join("\n\n")}\n`;
}

export type { ExportBlock };
export { exportBlocks, exportFilename, exportMarkdown, exportPlain };
