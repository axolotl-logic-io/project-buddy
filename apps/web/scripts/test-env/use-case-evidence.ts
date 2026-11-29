import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import {
  PRIMARY_USE_CASE_LANES,
  type UseCaseLane,
} from "./primary-use-case-lanes.ts";
import { printRerun } from "./rerun-command.ts";

interface UseCaseEvidence {
  readonly titles: readonly string[];
  readonly at: string;
  readonly passed: boolean;
}

const SLUG_TITLE = /^use_case_[a-z0-9_]+$/u;
const KNOWN_SLUGS = new Set<string>(
  Object.values(PRIMARY_USE_CASE_LANES).flat(),
);

function caseCoverageProblems(
  lane: UseCaseLane,
  tests: Iterable<UseCaseEvidence>,
): readonly string[] {
  const passed = new Set<string>();
  const problems = new Set<string>();
  for (const { titles, at, passed: testPassed } of tests) {
    const slugs = titles.filter((title) => SLUG_TITLE.test(title));
    if (lane === "system" && slugs.length === 0) {
      problems.add(`${at}: system test needs a use-case title or group`);
    }
    for (const slug of slugs) {
      if (!KNOWN_SLUGS.has(slug)) {
        problems.add(`${at}: unknown use case ${slug}`);
      }
      if (testPassed) {
        passed.add(slug);
      }
    }
  }
  for (const slug of PRIMARY_USE_CASE_LANES[lane]) {
    if (!passed.has(slug)) {
      problems.add(`${slug}: no passing test in test:${lane}`);
    }
  }
  return [...problems];
}

function reportUseCaseProblems(
  lane: UseCaseLane,
  tests: Iterable<UseCaseEvidence>,
): boolean {
  const problems = caseCoverageProblems(lane, tests);
  if (problems.length === 0) {
    return false;
  }
  process.stderr.write(`Use-case check failed\n${problems.join("\n")}\n`);
  printRerun(`PB_USE_CASE_LANE=${lane} mise run //apps/web:test:${lane}`);
  return true;
}

function checkUseCaseEvidence(
  lane: UseCaseLane,
  tests: Iterable<UseCaseEvidence>,
): boolean {
  const { PB_USE_CASE_EVIDENCE_DIR: directory } = process.env;
  if (directory === undefined) {
    return reportUseCaseProblems(lane, tests);
  }

  // Keep only the fields the gate uses. Unlabelled system tests still need
  // an observation so the verifier can report missing use-case titles.
  const evidence: UseCaseEvidence[] = [];
  for (const { titles, at, passed } of tests) {
    const slugs = titles.filter((title) => SLUG_TITLE.test(title));
    if (slugs.length > 0 || lane === "system") {
      evidence.push({ titles: slugs, at, passed });
    }
  }
  if (reportUseCaseProblems(lane, evidence)) {
    return true;
  }
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(directory, "evidence.json"),
    JSON.stringify({ lane, evidence }),
  );
  return false;
}

export type { UseCaseEvidence };
export { checkUseCaseEvidence, reportUseCaseProblems, SLUG_TITLE };
