import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { processSetting } from "../../../../scripts/node-environment.ts";
import {
  PRIMARY_USE_CASE_LANES,
  SLUG_TITLE,
  type UseCaseLane,
} from "./primary-use-case-lanes.ts";
import { quarantineChoice } from "./quarantine.mts";
import { quarantinedUseCases } from "./quarantine-scan.ts";
import { printRerun } from "./rerun-command.mts";

interface UseCaseEvidence {
  readonly titles: readonly string[];
  readonly at: string;
  readonly passed: boolean;
  // A group observation has no test outcome.
  readonly skippedAsQuarantined?: boolean;
}

interface EvidenceShard {
  readonly current: number;
  readonly total: number;
}

const KNOWN_SLUGS = new Set<string>(
  Object.values(PRIMARY_USE_CASE_LANES).flat(),
);

function testTask(lane: UseCaseLane): string {
  switch (lane) {
    case "browser":
      return "test:ui-integration";
    case "system":
      return "test:built-site";
    default:
      return `test:${lane}`;
  }
}

// The lane's problems, and the primary use cases it lacks a passing test of
// whose tests are quarantined and skipped, which `excused` holds.
function caseCoverageProblems(
  lane: UseCaseLane,
  tests: Iterable<UseCaseEvidence>,
  excused: ReadonlySet<string>,
): { problems: readonly string[]; skipped: readonly string[] } {
  const passed = new Set<string>();
  const problems = new Set<string>();
  const unquarantined = new Set<string>();
  for (const {
    titles,
    at,
    passed: testPassed,
    skippedAsQuarantined,
  } of tests) {
    const slugs = titles.filter((title) => SLUG_TITLE.test(title));
    if (lane === "system" && slugs.length === 0) {
      problems.add(`${at}: system test needs a use-case title or group`);
    }
    for (const slug of slugs) {
      if (!KNOWN_SLUGS.has(slug)) {
        problems.add(`${at}: unknown use case ${slug}`);
      }
      if (skippedAsQuarantined === false) {
        unquarantined.add(slug);
      }
      if (testPassed) {
        passed.add(slug);
      }
    }
  }
  const skipped: string[] = [];
  for (const slug of PRIMARY_USE_CASE_LANES[lane]) {
    if (passed.has(slug)) {
      // Covered.
    } else if (excused.has(slug) && !unquarantined.has(slug)) {
      skipped.push(slug);
    } else {
      problems.add(`${slug}: no passing test in ${testTask(lane)}`);
    }
  }
  return { problems: [...problems], skipped };
}

// Reports what the lane's evidence lacks, and returns whether it lacks
// anything. A run that skips the quarantined tests needs no passing test of
// a use case whose tests are quarantined; a run of only those needs none.
function reportUseCaseProblems(
  lane: UseCaseLane,
  tests: Iterable<UseCaseEvidence>,
  { mode, reason }: ReturnType<typeof quarantineChoice> = quarantineChoice(),
): boolean {
  if (mode === "only") {
    process.stdout.write(
      `Use-case check skipped: the run has only the quarantined tests (${reason}).\n`,
    );
    return false;
  }
  let excused = new Set<string>();
  if (mode === "skip") {
    excused = quarantinedUseCases(lane);
  }
  const { problems, skipped } = caseCoverageProblems(lane, tests, excused);
  for (const slug of skipped) {
    process.stdout.write(
      `${slug}: no passing test in ${testTask(lane)}, since its quarantined tests were skipped (${reason}).\n`,
    );
  }
  if (problems.length === 0) {
    return false;
  }
  process.stderr.write(`Use-case check failed\n${problems.join("\n")}\n`);
  printRerun(`PB_USE_CASE_LANE=${lane} mise run //apps/web:${testTask(lane)}`);
  return true;
}

function checkUseCaseEvidence(
  lane: UseCaseLane,
  tests: Iterable<UseCaseEvidence>,
  shard?: EvidenceShard,
): boolean {
  const directory = processSetting("evidenceDir");
  if (directory === undefined) {
    return reportUseCaseProblems(lane, tests);
  }

  // Keep only the fields the gate uses. Unlabelled system tests still need
  // an observation so the verifier can report missing use-case titles.
  const evidence: UseCaseEvidence[] = [];
  for (const { titles, ...observation } of tests) {
    const slugs = titles.filter((title) => SLUG_TITLE.test(title));
    if (slugs.length > 0 || lane === "system") {
      evidence.push({ ...observation, titles: slugs });
    }
  }
  // The CI gate verifies system coverage across all shards.
  if (shard === undefined && reportUseCaseProblems(lane, evidence)) {
    return true;
  }
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(directory, "evidence.json"),
    JSON.stringify({ lane, mode: quarantineChoice().mode, shard, evidence }),
  );
  return false;
}

export type { UseCaseEvidence };
export { checkUseCaseEvidence, reportUseCaseProblems };
