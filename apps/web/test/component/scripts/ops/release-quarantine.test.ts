// `mise run deploy` lists integration's quarantined tests among the release
// PR's checks (scripts/ops/release-quarantine.ts).
import { describe, expect, test } from "vitest";
import {
  quarantinedTestsIn,
  quarantineLines,
} from "../../../../../../scripts/ops/release-quarantine.ts";

const SOURCES = import.meta.glob<string>("../../../quarantine.mts", {
  query: "?raw",
  import: "default",
  eager: true,
});
const REGISTRY: string = SOURCES["../../../quarantine.mts"] ?? "";
const EMPTY_LIST = "const QUARANTINED_TESTS: readonly QuarantinedTest[] = [];";

describe("release quarantine", () => {
  test("loads the list from its source alone", async () => {
    await expect(quarantinedTestsIn(REGISTRY)).resolves.toStrictEqual([]);

    const listed = REGISTRY.replace(
      EMPTY_LIST,
      'const QUARANTINED_TESTS: readonly QuarantinedTest[] = [{ file: "test/system/a.spec.ts", test: "signs out", issue: 1346, since: "2026-12-01" }];',
    );

    await expect(quarantinedTestsIn(listed)).resolves.toStrictEqual([
      {
        file: "test/system/a.spec.ts",
        test: "signs out",
        issue: 1346,
        since: "2026-12-01",
      },
    ]);
  });

  test("says when no test is quarantined", () => {
    expect(quarantineLines([])).toStrictEqual(["- Quarantined tests: none."]);
  });

  test("lists each quarantined test with its issue and day", () => {
    expect(
      quarantineLines([
        {
          file: "test/system/a.spec.ts",
          test: "signing out > signs out",
          issue: 1346,
          since: "2026-12-01",
        },
      ]),
    ).toStrictEqual([
      "- Quarantined tests: CI skips these on pull requests into integration. This release runs them with the rest of the suite:",
      "  - `test/system/a.spec.ts` > signing out > signs out: #1346, quarantined since 2026-12-01.",
    ]);
  });
});
