// What a test run does with the quarantined tests (test/quarantine.mts).
// PB_QUARANTINE chooses the mode:
//
// - unset or "run": run them with every other test.
// - "skip": skip them.
// - "only": run only them, to keep measuring their flakes.
// - "ci": choose by the GitHub Actions event. A pull request into
//   integration, or a push to it, skips them; anything else, such as a
//   release pull request into main, runs them.
//
// The Vitest and Playwright configs filter the tests by the mode, and the
// test reporters log it with the quarantined tests' results, in the job
// summary too on GitHub Actions.
//
// No import.meta: Playwright loads its config and reporters as CommonJS.
import { appendFileSync } from "node:fs";
import process from "node:process";
import type { TestUserConfig } from "vitest/node";
import {
  QUARANTINED_TESTS,
  type QuarantinedTest,
} from "../../test/quarantine.mts";
import type { UseCaseLane } from "./primary-use-case-lanes.ts";
import { literalPattern } from "./rerun-command.mts";

type QuarantineMode = "run" | "skip" | "only";

interface QuarantineChoice {
  readonly mode: QuarantineMode;
  // Why the run has this mode, for its log.
  readonly reason: string;
}

// One run of a test that carries the quarantine tag. `test` is its titles
// from the file's outermost group, joined by " > ".
interface QuarantinedResult {
  readonly file: string;
  readonly test: string;
  readonly state: "passed" | "failed" | "skipped";
}

interface TitleFilter {
  grep?: RegExp;
  grepInvert?: RegExp;
}

const MODES = ["run", "skip", "only"] as const;
const QUARANTINE_TAG = "quarantined";
const PLAYWRIGHT_QUARANTINE_TAG = `@${QUARANTINE_TAG}`;
// Playwright matches these against a test's titles followed by its tags.
const PLAYWRIGHT_TAGGED = /@quarantined(?![\w-])/u;
const PLAYWRIGHT_UNTAGGED = /^(?![\s\S]*@quarantined(?![\w-]))/u;
const INTEGRATION = "integration";

const SERVER_TEST = /\.server\.test\.ts$/u;
const BROWSER_TEST = /\.browser\.test\.tsx$/u;
const SYSTEM_TEST = /^test\/(?:system|acceptance)\/.+\.spec\.ts$/u;
// The placeholders Vitest fills in a `test.each` title, such as %s and $name.
const TITLE_PLACEHOLDER = /%[sdifjoc#$%]|\$[\w.]+/u;

function ciChoice(): QuarantineChoice {
  const {
    GITHUB_EVENT_NAME: event = "",
    GITHUB_BASE_REF: base = "",
    GITHUB_REF_NAME: ref = "",
  } = process.env;
  if (event === "pull_request") {
    let mode: QuarantineMode = "run";
    if (base === INTEGRATION) {
      mode = "skip";
    }
    return { mode, reason: `a pull request into ${base}` };
  }
  if (event === "") {
    return { mode: "run", reason: "no GitHub Actions event" };
  }
  let mode: QuarantineMode = "run";
  if (event === "push" && ref === INTEGRATION) {
    mode = "skip";
  }
  return { mode, reason: `a ${event} event on ${ref}` };
}

// The run's mode from PB_QUARANTINE. Throws on a value it doesn't know, so
// a mistyped mode never runs or skips tests unnoticed.
function quarantineChoice(): QuarantineChoice {
  const { PB_QUARANTINE: setting = "" } = process.env;
  if (setting === "") {
    return { mode: "run", reason: "PB_QUARANTINE is unset" };
  }
  if (setting === "ci") {
    const { mode, reason } = ciChoice();
    return { mode, reason: `PB_QUARANTINE=ci, for ${reason}` };
  }
  const mode = MODES.find((candidate) => candidate === setting);
  if (mode === undefined) {
    throw new Error(
      `PB_QUARANTINE must be run, skip, only or ci, not ${JSON.stringify(setting)}`,
    );
  }
  return { mode, reason: `PB_QUARANTINE=${mode}` };
}

// Vitest's tagsFilter for the run's mode, to spread into a root config's
// `test`. Vitest types tagsFilter as a command-line option, but it also
// reads it from the root config and applies it to every project.
function vitestTagsFilter(): Pick<TestUserConfig, "tagsFilter"> {
  const { mode } = quarantineChoice();
  if (mode === "skip") {
    return { tagsFilter: [`!${QUARANTINE_TAG}`] };
  }
  if (mode === "only") {
    return { tagsFilter: [QUARANTINE_TAG] };
  }
  return {};
}

// A Playwright project's grep and grepInvert for the run's mode, given the
// project's own grep, if it has one.
function playwrightFilter(grep?: RegExp): TitleFilter {
  const { mode } = quarantineChoice();
  const filter: TitleFilter = {};
  if (grep !== undefined) {
    filter.grep = grep;
  }
  if (mode === "skip") {
    filter.grepInvert = PLAYWRIGHT_TAGGED;
  } else if (mode === "only" && grep === undefined) {
    filter.grep = PLAYWRIGHT_TAGGED;
  } else if (mode === "only") {
    filter.grepInvert = PLAYWRIGHT_UNTAGGED;
  }
  return filter;
}

// The gated test task that runs a test file, given from apps/web.
function laneOf(file: string): UseCaseLane {
  if (SERVER_TEST.test(file)) {
    return "server";
  }
  if (BROWSER_TEST.test(file)) {
    return "browser";
  }
  if (SYSTEM_TEST.test(file)) {
    return "system";
  }
  return "repository";
}

function quarantinedIn(lane: UseCaseLane): readonly QuarantinedTest[] {
  return QUARANTINED_TESTS.filter(({ file }) => laneOf(file) === lane);
}

// Whether a run belongs to an entry: the entry's test itself, a `test.each`
// case of it, or a test in its group.
function belongsTo(entry: QuarantinedTest, result: QuarantinedResult): boolean {
  const title = entry.test
    .split(TITLE_PLACEHOLDER)
    .map(literalPattern)
    .join("[\\s\\S]*?");
  const own = new RegExp(`^${title}(?: > [\\s\\S]*)?$`, "u");
  return entry.file === result.file && own.test(result.test);
}

function outcome(
  mode: QuarantineMode,
  entry: QuarantinedTest,
  results: readonly QuarantinedResult[],
): "failed" | "passed" | "skipped" | "didn't run" {
  const states = results
    .filter((result) => belongsTo(entry, result))
    .map(({ state }) => state);
  if (states.includes("failed")) {
    return "failed";
  }
  if (states.includes("passed")) {
    return "passed";
  }
  if (states.length > 0 || mode === "skip") {
    return "skipped";
  }
  return "didn't run";
}

function headline({ mode, reason }: QuarantineChoice, count: number): string {
  const title = `Quarantine: ${mode} (${reason}).`;
  if (count === 0) {
    return `${title} No test of this run is quarantined.`;
  }
  if (mode === "skip") {
    return `${title} These quarantined tests didn't run; pull requests into main still run them:`;
  }
  if (mode === "only") {
    return `${title} Only these quarantined tests ran:`;
  }
  return `${title} Every test ran, these quarantined ones included:`;
}

// Logs the run's mode and each quarantined test whose file `inRun` holds,
// with its result and issue. On GitHub Actions it adds them to the job
// summary, when there are any.
function reportQuarantine(
  inRun: (file: string) => boolean,
  results: readonly QuarantinedResult[],
): void {
  const choice = quarantineChoice();
  const entries = QUARANTINED_TESTS.filter(({ file }) => inRun(file));
  const lines = entries.map(
    (entry) =>
      `${entry.file} > ${entry.test}: ${outcome(choice.mode, entry, results)}. #${entry.issue}, quarantined since ${entry.since}.`,
  );
  const title = headline(choice, entries.length);
  process.stdout.write(
    `${[title, ...lines.map((line) => `  ${line}`)].join("\n")}\n`,
  );
  const { GITHUB_STEP_SUMMARY: summary } = process.env;
  if (summary !== undefined && summary !== "" && entries.length > 0) {
    const items = lines.map((line) => `- ${line}`);
    appendFileSync(summary, `${[title, "", ...items, ""].join("\n")}\n`);
  }
}

export type { QuarantinedResult };
export {
  laneOf,
  PLAYWRIGHT_QUARANTINE_TAG,
  playwrightFilter,
  QUARANTINE_TAG,
  quarantineChoice,
  quarantinedIn,
  reportQuarantine,
  vitestTagsFilter,
};
