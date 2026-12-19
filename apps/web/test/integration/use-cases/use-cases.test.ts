/// <reference types="vite/client" />
// The use-case documents and their primary lane map stay in step.
import { describe, expect, test } from "vitest";
import { PRIMARY_USE_CASE_LANES } from "../../../scripts/test-env/primary-use-case-lanes.ts";

const CASE_FILES = import.meta.glob<string>("./*.md", {
  base: "/use-cases",
  query: "?raw",
  import: "default",
  eager: true,
});
const E2E_FILES = import.meta.glob<string>(
  ["/test/system/**/*.ts", "/test/acceptance/**/*.ts"],
  {
    query: "?raw",
    import: "default",
    eager: true,
  },
);

const SLUG = /use_case_[a-z0-9_]+/gu;
const CASE_HEADING = /^## (?<slug>use_case_[a-z0-9_]+)$/gmu;
const HEADING = /^#{1,6} (?<heading>.+)$/gmu;
// A Markdown link with no scheme: [text](file.md#anchor), either part
// optional.
const RELATIVE_LINK =
  /\[(?<text>[^\]]*)\]\((?![a-z]+:)(?<file>[^)#]*)(?:#(?<anchor>[^)]*))?\)/gu;
const LINKED_SLUG = /^`(?<slug>use_case_[a-z0-9_]+)`$/u;
const NOT_IN_ANCHOR = /[^\p{L}\p{N}\s_-]/gu;
const SPACE = /\s/gu;
// The group `name` of every match of pattern in text.
function capturesIn(
  text: string,
  pattern: RegExp,
  name: string,
): readonly string[] {
  return [...text.matchAll(pattern)].flatMap(
    (match) => match.groups?.[name] ?? [],
  );
}

// The anchor a heading gets, as GitHub writes it.
function anchorOf(heading: string): string {
  return heading.toLowerCase().replace(NOT_IN_ANCHOR, "").replace(SPACE, "-");
}

// The case file a link in the case file `from` leads to: its own file when
// the link names none.
function linkedFile(from: string, file: string): string | undefined {
  if (file === "") {
    return CASE_FILES[from];
  }
  return CASE_FILES[`./${file}`];
}

// Why a link in the case file `from` doesn't lead where it says, if it
// doesn't. A link named by a slug must lead to that case.
function linkProblems(
  from: string,
  { text = "", file = "", anchor }: Partial<Record<string, string>>,
): readonly string[] {
  const target = linkedFile(from, file);
  if (target === undefined) {
    return [`${from}: no file ${file}`];
  }
  if (
    anchor !== undefined &&
    !capturesIn(target, HEADING, "heading").map(anchorOf).includes(anchor)
  ) {
    return [`${from}: no heading #${anchor} in ${file}`];
  }
  const { slug } = LINKED_SLUG.exec(text)?.groups ?? {};
  if (slug !== undefined && anchor !== slug) {
    return [`${from}: ${text} leads to #${anchor ?? ""}`];
  }
  return [];
}

const CASES = Object.values(CASE_FILES).flatMap((text) =>
  capturesIn(text, CASE_HEADING, "slug"),
);
const MAPPED = Object.values(PRIMARY_USE_CASE_LANES).flat();

describe("the use cases", () => {
  test("each have a slug no other case has", () => {
    const repeated = CASES.filter(
      (slug, index) => CASES.indexOf(slug) !== index,
    );

    expect(repeated).toStrictEqual([]);
  });

  test("each have exactly one primary lane", () => {
    expect([...MAPPED].sort()).toStrictEqual([...CASES].sort());
    expect(CASES.length).toBeGreaterThan(0);
  });
});

describe("the use case files", () => {
  test("include every area in the index", () => {
    const index = (CASE_FILES["./README.md"] ?? "").split("## Areas")[1] ?? "";
    const indexed = new Set(
      [...index.matchAll(RELATIVE_LINK)].map((link) => {
        const { file } = link.groups ?? {};
        return file;
      }),
    );
    const missing = Object.keys(CASE_FILES).filter(
      (path) => path !== "./README.md" && !indexed.has(path.slice(2)),
    );

    expect(missing).toStrictEqual([]);
  });

  test("are the only slugs the e2e files and the cases name", () => {
    const named = [...Object.values(E2E_FILES), ...Object.values(CASE_FILES)]
      .flatMap((text) => text.match(SLUG) ?? [])
      .filter((slug) => !CASES.includes(slug));

    expect(named).toStrictEqual([]);
  });

  test("link only to files and headings that exist", () => {
    const broken = Object.entries(CASE_FILES).flatMap(([from, text]) =>
      [...text.matchAll(RELATIVE_LINK)].flatMap((link) =>
        linkProblems(from, link.groups ?? {}),
      ),
    );

    expect(broken).toStrictEqual([]);
  });
});
