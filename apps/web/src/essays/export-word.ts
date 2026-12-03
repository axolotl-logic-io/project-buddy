import {
  AlignmentType,
  Document,
  type IParagraphOptions,
  type IRunOptions,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import type { ExportBlock } from "./export-formats.ts";

const INCH = 1440;
const HALF_INCH: number = INCH / 2;
const QUARTER_INCH: number = HALF_INCH / 2;
const LETTER_WIDTH = 8.5;
const LETTER_HEIGHT = 11;
const MAX_OUTLINE_LEVEL = 8;
const VISIBLE_INDENT_LEVELS = 5;
const LINE_BREAK = /\r?\n/u;

function xmlText(text: string): string {
  return Array.from(text)
    .filter(
      (character) =>
        character === "\t" ||
        character === "\n" ||
        character === "\r" ||
        (character >= " " && character <= "\uD7FF") ||
        (character >= "\uE000" && character <= "\uFFFD") ||
        character.length === 2,
    )
    .join("");
}

function wordParagraph({ kind, depth, runs }: ExportBlock): Paragraph {
  const options: IParagraphOptions = {
    children: runs.flatMap(({ text, italic }) =>
      xmlText(text)
        .split(LINE_BREAK)
        .map((line, index) => {
          const run: IRunOptions = {
            text: line,
            italics: italic || kind === "section",
            break: Number(index > 0),
          };
          return new TextRun(run);
        }),
    ),
  };
  switch (kind) {
    case "title":
    case "works-cited":
      return new Paragraph({
        ...options,
        alignment: AlignmentType.CENTER,
        keepNext: true,
        pageBreakBefore: kind === "works-cited",
      });
    case "section":
      return new Paragraph({
        ...options,
        indent: {
          left: Math.min(depth - 1, VISIBLE_INDENT_LEVELS) * QUARTER_INCH,
        },
        outlineLevel: Math.min(depth - 1, MAX_OUTLINE_LEVEL),
        keepNext: true,
      });
    case "entry":
      return new Paragraph({
        ...options,
        indent: { left: HALF_INCH, hanging: HALF_INCH },
        keepLines: true,
      });
    default:
      return new Paragraph({ ...options, indent: { firstLine: HALF_INCH } });
  }
}

async function exportWord(blocks: readonly ExportBlock[]): Promise<Blob> {
  const document = new Document({
    styles: {
      default: {
        document: {
          run: { font: "Times New Roman", size: 24 },
          paragraph: { spacing: { line: 480, before: 0, after: 0 } },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: LETTER_WIDTH * INCH, height: LETTER_HEIGHT * INCH },
            margin: { top: INCH, bottom: INCH, left: INCH, right: INCH },
          },
        },
        children: blocks.map(wordParagraph),
      },
    ],
  });
  return await Packer.toBlob(document);
}

export { exportWord };
