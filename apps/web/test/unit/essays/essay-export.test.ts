import { describe, expect, test } from "vitest";
import {
  exportBlocks,
  exportFilename,
  exportMarkdown,
  exportPlain,
} from "@/client/features/essays/export-formats.ts";
import { citationMarker } from "@/shared/domain/essays/citation.ts";
import {
  type ExportCitation,
  flattenEssay,
} from "@/shared/domain/essays/essay-export.ts";
import { NODE_ID, type OutlineNode } from "@/shared/domain/essays/outline.ts";
import { entryFromBib } from "@/shared/domain/zotero/works-cited.ts";

function section(name: string, parentId: OutlineNode["parentId"]): OutlineNode {
  return {
    id: NODE_ID.parse(crypto.randomUUID()),
    kind: "section",
    name,
    parentId,
  };
}

function paragraph(
  content: string,
  parentId: OutlineNode["parentId"] = null,
): OutlineNode {
  return {
    id: NODE_ID.parse(crypto.randomUUID()),
    kind: "paragraph",
    content,
    parentId,
  };
}

function citation(label: string, entry = label): ExportCitation {
  return {
    id: crypto.randomUUID(),
    defaultText: label,
    ownText: null,
    entry: entryFromBib(entry),
    workKey: label,
  };
}

describe("essay export", () => {
  test("flattens by sibling order, keeping ancestors of written paragraphs and reporting empty sections in outline order", () => {
    const empty = section("Counterarguments", null);
    const outer = section("Floods", null);
    const inner = section("Accounts", outer.id);
    const removedChild = section(
      "Unreachable",
      NODE_ID.parse(crypto.randomUUID()),
    );
    const before = paragraph("Opening");
    const inside = paragraph("Body", inner.id);
    const after = paragraph("Closing");
    const essay = flattenEssay(
      "River towns",
      [
        inside,
        before,
        empty,
        outer,
        inner,
        section("Levees", empty.id),
        removedChild,
        paragraph("Removed prose", removedChild.id),
        after,
      ],
      new Map(),
    );

    expect(essay.omitted).toStrictEqual(["Counterarguments", "Levees"]);
    expect(exportPlain(exportBlocks(essay, false))).toBe(
      "River towns\n\nOpening\n\nBody\n\nClosing",
    );
    expect(exportMarkdown(exportBlocks(essay, true))).toBe(
      "# River towns\n\nOpening\n\n## Floods\n\n### Accounts\n\nBody\n\nClosing\n",
    );
  });

  test.each([
    ["It rose.  @ \t\n @", "It rose (Barry 112; Lee)."],
    ['It rose."  @', 'It rose (Barry 112)."'],
    ["[It rose?!’] @", "[It rose (Barry 112)?!’]"],
    ["It rose!@ And rose? @", "It rose (Barry 112)! And rose (Lee)?"],
    ["It rose, @ and crested @.", "It rose, (Barry 112) and crested (Lee)."],
    ["It rose @ again.", "It rose (Barry 112) again."],
    ["@ It rose.", "(Barry 112) It rose."],
  ])(
    "places citation groups within prose %s",
    (source: string, expected: string) => {
      const barry = { ...citation("Barry"), ownText: "Barry 112" };
      const lee = citation("Lee");
      const node = paragraph(
        source
          .replace("@", citationMarker(barry.id))
          .replace("@", citationMarker(lee.id)),
      );
      const essay = flattenEssay(
        "River towns",
        [node],
        new Map([[node.id, [lee, barry]]]),
      );

      expect(essay.body).toMatchObject([{ text: expected }]);
    },
  );

  test("lists only cited works in Works Cited order and preserves italic runs and saved copies", () => {
    const lee = {
      ...citation("Lee", "Lee, Ana. <i>Delta Voices</i>, 2004."),
      workKey: "library:lee",
    };
    const otherLee = {
      ...citation("Lee"),
      entry: lee.entry,
      workKey: lee.workKey,
    };
    const barry = citation("Barry", "Barry, John M. <i>Rising Tide</i>, 1997.");
    const anonymous = citation("Floods", "“The Floods.”");
    const unused = citation("Daniel", "Daniel, Pete.");
    const text = [lee, barry, otherLee, anonymous]
      .map(({ id }) => citationMarker(id))
      .join(" ");
    const node = paragraph(`Accounts. ${text}`);
    const essay = flattenEssay(
      "River towns",
      [node],
      new Map([[node.id, [unused, lee, barry, otherLee, anonymous]]]),
    );

    expect(exportMarkdown(exportBlocks(essay, false))).toContain(
      "## Works Cited\n\nBarry, John M. *Rising Tide*, 1997.\n\n“The Floods.”\n\nLee, Ana. *Delta Voices*, 2004.\n",
    );
  });

  test("escapes literal Markdown in prose and uses safe title-based filenames", () => {
    const essay = flattenEssay(
      "River / towns?",
      [paragraph("1. *Literal* [words]\n---\nMore &amp; more")],
      new Map(),
    );

    expect(exportMarkdown(exportBlocks(essay, false))).toBe(
      "# River / towns?\n\n1\\. \\*Literal\\* \\[words\\]  \n\\---  \nMore \\&amp; more\n",
    );
    expect(exportFilename(essay.title, "md")).toBe("river-towns.md");
    expect(exportFilename("CON", "docx")).toBe("essay.docx");
  });
});
