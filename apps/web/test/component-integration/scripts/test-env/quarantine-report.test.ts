// The test reporters log the quarantine mode and each quarantined test's
// result and issue, and add them to the GitHub Actions job summary
// (reportQuarantine in scripts/test-env/quarantine.mts).
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { reportQuarantine } from "../../../../scripts/test-env/quarantine.mts";

import { writeQuarantinedFiles } from "../../../../scripts/test-env/quarantined-files.ts";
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
    {
      file: "test/system/flaky.[sign-in]+.spec.ts",
      test: "use_case_sign_out",
      issue: 1350,
      since: "2026-12-02",
    },
  ],
}));

let directory: string;
let summary: string;
let output: string;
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
    output = join(directory, "output");
    vi.stubEnv("GITHUB_OUTPUT", output);
    vi.stubEnv("GITHUB_BASE_REF", "");
    vi.stubEnv("GITHUB_REF_NAME", "");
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
      "Quarantine: skip (PB_QUARANTINE=skip). These quarantined tests were skipped. In CI, only pull requests into integration skip them:";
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

  test("lists each lane's files, with literal Playwright path patterns", () => {
    vi.stubEnv("PB_QUARANTINE", "ci");
    vi.stubEnv("GITHUB_EVENT_NAME", "pull_request");
    vi.stubEnv("GITHUB_BASE_REF", "integration");
    writeQuarantinedFiles();
    const systemPattern = "test/system/flaky\\.\\[sign-in\\]\\+\\.spec\\.ts";

    expect(readFileSync(output, "utf8")).toBe(
      `run=true\nrepository=${FLAKY}\nbrowser=\nserver=\nsystem=${systemPattern}\n`,
    );
  });

  test.each([
    ["ci", "pull_request", "main", ""],
    ["ci", "push", "", "integration"],
    ["run", "pull_request", "integration", ""],
    ["only", "pull_request", "integration", ""],
  ])("writes no output in %s mode on %s %s%s", (mode, event, base, ref) => {
    vi.stubEnv("PB_QUARANTINE", mode);
    vi.stubEnv("GITHUB_EVENT_NAME", event);
    vi.stubEnv("GITHUB_BASE_REF", base);
    vi.stubEnv("GITHUB_REF_NAME", ref);
    writeQuarantinedFiles();

    expect(() => readFileSync(output, "utf8")).toThrow("ENOENT");
  });
});
