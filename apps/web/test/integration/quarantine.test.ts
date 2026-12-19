// The quarantine list (test/quarantine.mts) names every test that carries the
// quarantine tag, and only those (scripts/test-env/quarantine-scan.ts).
import { describe, expect, test } from "vitest";
import { siteQuarantineProblems } from "../../scripts/test-env/quarantine-scan.ts";

describe("quarantine", () => {
  test("test/quarantine.mts lists exactly the tests that carry the quarantine tag", () => {
    expect(siteQuarantineProblems()).toStrictEqual([]);
  });
});
