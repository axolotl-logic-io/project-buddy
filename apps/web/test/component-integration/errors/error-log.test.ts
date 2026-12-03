/// <reference types="vite/client" />
import { describe, expect, test } from "vitest";

// Every module in src/errors/, and its tests in each level's errors/, as text.
const ERRORS_SOURCES = import.meta.glob<string>(
  ["/src/errors/*.ts", "/test/*/errors/*.ts"],
  { query: "?raw", import: "default", eager: true },
);

describe("the errors folder", () => {
  // Every store and error path imports the error log, so a rite passes it
  // facts about a reply rather than the log knowing the rite's replies.
  test("imports nothing from the rites", () => {
    const files = Object.keys(ERRORS_SOURCES);
    const importers = files.filter((file) =>
      (ERRORS_SOURCES[file] ?? "").includes('from "@/rites/'),
    );

    expect(files).toContain("/src/errors/error-log.ts");
    expect(importers).toStrictEqual([]);
  });
});
