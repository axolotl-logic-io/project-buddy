import { describe, expect, test } from "vitest";
import { countFile, mayCount } from "../../src/line-counts.ts";

// File sizes in bytes: a typical source file and one over the 1 MiB limit.
const SOURCE_BYTES = 2000;
const GENERATED_BYTES = 2_000_000;

const TYPESCRIPT = `#!/usr/bin/env node
import { a } from "./a.ts";
import {
  b,
  c,
} from "./b.ts";
import "./side-effect.ts";
const fs = require("node:fs");

// A line comment.
/* A block comment
   that spans lines. */
/** One line of docs. */
const value = a + b; // A trailing comment keeps this a code line.
/* inline */ const other = c;
const later = await import("./later.ts");

export {
  value,
  other,
};
export {
  d,
  e,
} from "./d.ts";
export * from "./f.ts";
`;

// Expected code lines in TYPESCRIPT after excluding comments, blanks, and imports.
const TYPESCRIPT_CODE_LINES = 7;

describe("countFile", () => {
  test("counts TypeScript code lines while skipping non-code lines", () => {
    expect(countFile("src/example.ts", TYPESCRIPT)).toBe(TYPESCRIPT_CODE_LINES);
  });

  test("names a script with no extension by its interpreter", () => {
    const script = "#!/bin/sh\n# Start the kiosk.\n. /etc/profile\n\nexec x\n";

    expect(countFile("rootfs/usr/local/bin/start", script)).toBe(1);
  });

  test("handles each language's own syntax when counting code lines", () => {
    expect([
      countFile("a.css", '@import "tailwindcss";\n/* Theme */\n.a { }\n'),
      countFile("a.sql", "-- Up\nCREATE TABLE a ();\n"),
      countFile("a.py", "from x import (\n  y,\n)\nimport z\n# Run\nrun()\n"),
      countFile("a.html", "<!--\n note\n-->\n<p>Hi</p>\n"),
    ]).toStrictEqual([1, 1, 1, 1]);
  });

  test("leaves out prose, binary, generated and unknown files", () => {
    expect([
      countFile("README.md", "# Title\n\nText.\n"),
      countFile("logo.png", "PNG\u0000data"),
      countFile("package-lock.json", "{}\n"),
      countFile("apps/web/drizzle/meta/0001_snapshot.json", "{}\n"),
      countFile("LICENSE", "MIT License\n"),
      countFile("font.woff2", "data"),
    ]).toStrictEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe("mayCount", () => {
  test("skips files too large to be hand-written source", () => {
    expect([
      mayCount("src/a.ts", SOURCE_BYTES),
      mayCount("src/huge.ts", GENERATED_BYTES),
      mayCount("notes.md", 10),
    ]).toStrictEqual([true, false, false]);
  });
});
