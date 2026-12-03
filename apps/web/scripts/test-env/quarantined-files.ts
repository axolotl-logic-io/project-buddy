// CI's test-quarantined job: writes `run=true` and each lane's quarantined
// test files to GITHUB_OUTPUT, as `<lane>=<arguments for its task>` lines,
// when the test jobs skip the quarantined tests
// (scripts/test-env/quarantine.mts). Writes nothing when they run them, or
// when no test is quarantined, so the job runs nothing. It needs only Node,
// not the npm packages, so that check stays cheap.

import { appendFileSync } from "node:fs";
import process from "node:process";
import { processSetting } from "../../../../scripts/node-environment.ts";
import { QUARANTINED_TESTS } from "../../test/quarantine.mts";
import type { UseCaseLane } from "./primary-use-case-lanes.ts";
import { quarantineChoice, quarantinedIn } from "./quarantine.mts";
import { literalPattern } from "./rerun-command.mts";

const LANES: readonly UseCaseLane[] = [
  "repository",
  "browser",
  "server",
  "system",
];

// The arguments that run a lane's quarantined files: file filters for
// Vitest, and regular expressions for Playwright.
function laneArguments(lane: UseCaseLane): string[] {
  const files = [...new Set(quarantinedIn(lane).map(({ file }) => file))];
  if (lane === "system") {
    return files.map(literalPattern);
  }
  return files;
}

function writeQuarantinedFiles(): void {
  const output = processSetting("githubOutput") ?? "";
  if (output === "") {
    throw new Error("Run this on GitHub Actions, which sets GITHUB_OUTPUT");
  }
  const { mode, reason } = quarantineChoice();
  if (mode !== "skip" || QUARANTINED_TESTS.length === 0) {
    process.stdout.write(
      `Nothing to run: the test jobs skip no quarantined test (${reason}; ${QUARANTINED_TESTS.length} quarantined).\n`,
    );
    return;
  }
  const lines = LANES.map((lane) => {
    const args = laneArguments(lane);
    process.stdout.write(`test:${lane}: ${args.join(" ") || "none"}\n`);
    return `${lane}=${args.join(" ")}`;
  });
  appendFileSync(output, `run=true\n${lines.join("\n")}\n`);
}

if (import.meta.main) {
  writeQuarantinedFiles();
}

export { writeQuarantinedFiles };
