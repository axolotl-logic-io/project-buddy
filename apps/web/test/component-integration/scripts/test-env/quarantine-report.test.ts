// The test reporters log the quarantine mode and each quarantined test's
// result and issue, and add them to the GitHub Actions job summary
// (reportQuarantine in scripts/test-env/quarantine.mts).
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { reportQuarantine } from "../../../../scripts/test-env/quarantine.mts";

import { scratchDirectory } from "../../../support/scratch-directory.mts";

const FLAKY = "test/component/flaky.test.ts";

vi.mock(import("../../../quarantine.mts"), () => ({
  QUARANTINED_TESTS: [
    {
      file: "test/component/flaky.test.ts",
      test: "group > case %s",
      issue: 1346,
      since: "2026-12-01",
    },
  ],
}));

let directory: string;
let summary: string;
let logged: string[];

function report(
  mode: string,
  states: ("passed" | "failed" | "skipped")[],
): void {
  vi.stubEnv("PB_QUARANTINE", mode);
  reportQuarantine(
    (file) => file === FLAKY,
    states.map((state, index) => ({
      file: FLAKY,
      test: `group > case ${index}`,
      state,
    })),
  );
}

describe("quarantine report", () => {
  beforeEach(() => {
    directory = scratchDirectory("buddy-quarantine-report");
    summary = join(directory, "summary.md");
    vi.stubEnv("GITHUB_STEP_SUMMARY", summary);
    logged = [];
    vi.spyOn(process.stdout, "write").mockImplementation((text) => {
      logged.push(String(text));
      return true;
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(directory, { recursive: true, force: true });
  });

  test("a run that skips the quarantined tests names them and their issues", () => {
    report("skip", ["skipped", "skipped"]);
    const intro =
      "Quarantine: skip (PB_QUARANTINE=skip). These quarantined tests were skipped:";
    const expected = [
      intro,
      `  ${FLAKY} > group > case %s: skipped. #1346, quarantined since 2026-12-01.`,
    ];

    expect(logged.join("")).toBe(`${expected.join("\n")}\n`);
    expect(readFileSync(summary, "utf8")).toContain(
      `${intro}\n\n- ${FLAKY} > group > case %s: skipped. #1346`,
    );
  });

  test("a run of only the quarantined tests reports a failure of any case", () => {
    report("only", ["passed", "failed"]);

    expect(logged.join("")).toContain(
      `  ${FLAKY} > group > case %s: failed. #1346`,
    );
    expect(readFileSync(summary, "utf8")).toContain(
      "Quarantine: only (PB_QUARANTINE=only). Only these quarantined tests ran:",
    );
  });

  test("a run of every test reports the quarantined ones' results", () => {
    report("run", ["passed", "passed"]);

    expect(logged.join("")).toContain(
      `  ${FLAKY} > group > case %s: passed. #1346`,
    );
  });

  test("a run with no quarantined test logs its mode and leaves the summary alone", () => {
    vi.stubEnv("PB_QUARANTINE", "skip");
    reportQuarantine(() => false, []);

    expect(logged.join("")).toBe(
      "Quarantine: skip (PB_QUARANTINE=skip). No test of this run is quarantined.\n",
    );
    expect(() => readFileSync(summary, "utf8")).toThrow("ENOENT");
  });
});
