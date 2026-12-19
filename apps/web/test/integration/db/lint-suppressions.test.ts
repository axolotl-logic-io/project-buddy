/// <reference types="vite/client" />
import { describe, expect, test } from "vitest";

// Every source file in src/ and test/ but this one, which names what it
// looks for, and the Playwright specs in test/system/: by path, relative to
// src/server/infrastructure/db/ and test/integration/db/; each test level mirrors src/'s
// folders, so no two paths clash.
const SOURCES: Readonly<Record<string, string>> = {
  ...import.meta.glob<string>("../../../**/*.{ts,tsx}", {
    base: "/src/server/infrastructure/db",
    query: "?raw",
    import: "default",
    eager: true,
  }),
  ...import.meta.glob<string>(
    ["../../**/*.{ts,tsx}", "!../../system/**", "!./lint-suppressions.test.ts"],
    {
      base: "/test/integration/db",
      query: "?raw",
      import: "default",
      eager: true,
    },
  ),
};

const PARAGRAPH_FIELD = "../../../client/features/essays/paragraph-field.tsx";
const MULTILINE_EDITING_HOST =
  /<div\s[^>]*role="textbox"[^>]*aria-multiline="true"[^>]*contentEditable=\{/u;
const SUPPRESSION = /biome-ignore\s+(?<rule>\S+):\s*(?<reason>.*)/gu;

function suppressions(): { path: string; rule: string; reason: string }[] {
  return Object.entries(SOURCES).flatMap(([path, source]) =>
    [...source.matchAll(SUPPRESSION)].map((match) => {
      const { rule = "", reason = "" } = match.groups ?? {};
      return { path, rule, reason };
    }),
  );
}

// A composite key uses the { columns } overload, and its
// noDeprecatedImports suppression must name
// https://github.com/biomejs/biome/issues/7636.
describe("lint suppressions", () => {
  test("no source declares a key with drizzle's PrimaryKeyBuilder", () => {
    expect(
      Object.keys(SOURCES).filter((path) =>
        SOURCES[path]?.includes("PrimaryKeyBuilder"),
      ),
    ).toStrictEqual([]);
  });

  test("suppress only documented false positives", () => {
    expect(
      suppressions().filter(({ path, rule, reason }) => {
        if (
          rule === "lint/suspicious/noDeprecatedImports" &&
          reason.includes("https://github.com/biomejs/biome/issues/7636")
        ) {
          return false;
        }
        // A textarea cannot hold the Essay's inline citation buttons. The
        // editing host needs the explicit role to expose a multiline textbox.
        const { [PARAGRAPH_FIELD]: paragraphField = "" } = SOURCES;
        return !(
          path === PARAGRAPH_FIELD &&
          rule === "lint/a11y/useSemanticElements" &&
          reason ===
            "The multiline editing host contains interactive inline citations." &&
          MULTILINE_EDITING_HOST.test(paragraphField)
        );
      }),
    ).toStrictEqual([]);
  });
});
