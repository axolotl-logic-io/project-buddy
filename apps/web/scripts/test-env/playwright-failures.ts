import { relative } from "node:path";
import process from "node:process";
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestError,
} from "@playwright/test/reporter";
import {
  laneOf,
  PLAYWRIGHT_QUARANTINE_TAG,
  type QuarantinedResult,
  reportQuarantine,
} from "./quarantine.mts";
import { literalPattern, printRerun } from "./rerun-command.mts";
import {
  checkUseCaseEvidence,
  type UseCaseEvidence,
} from "./use-case-evidence.ts";

const COMMAND = "mise run //apps/web:test:system";

function reportFileError(error: TestError): void {
  if (error.location !== undefined) {
    const file = relative(process.cwd(), error.location.file);
    if (
      file.startsWith("test/system/") ||
      file.startsWith("test/acceptance/")
    ) {
      printRerun(COMMAND, [literalPattern(file)]);
    }
  }
}

// The test's titles from its file's outermost group.
function titlesOf(testCase: TestCase): string[] {
  const titles = [testCase.title];
  for (
    let group: Suite | undefined = testCase.parent;
    group?.type === "describe";
    group = group.parent
  ) {
    titles.unshift(group.title);
  }
  return titles;
}

function* quarantinedResults(suite: Suite): Generator<QuarantinedResult> {
  for (const testCase of suite.allTests()) {
    if (testCase.tags.includes(PLAYWRIGHT_QUARANTINE_TAG)) {
      const outcome = testCase.outcome();
      let state: QuarantinedResult["state"] = "failed";
      if (outcome === "expected") {
        state = "passed";
      } else if (outcome === "skipped") {
        state = "skipped";
      }
      yield {
        file: relative(process.cwd(), testCase.location.file),
        test: titlesOf(testCase).join(" > "),
        state,
      };
    }
  }
}

function* collectCaseEvidence(suite: Suite): Generator<UseCaseEvidence> {
  for (const testCase of suite.allTests()) {
    const { file, line } = testCase.location;
    const testFile = relative(process.cwd(), file);
    // Playwright also runs component integration tests of its helpers.
    if (laneOf(testFile) === "system") {
      yield {
        titles: titlesOf(testCase),
        at: `${testFile}:${line}`,
        skippedAsQuarantined:
          testCase.outcome() === "skipped" &&
          testCase.tags.includes(PLAYWRIGHT_QUARANTINE_TAG),
        passed:
          testCase.expectedStatus === "passed" &&
          testCase.results.some(({ status }) => status === "passed"),
      };
    }
  }
}

class PlaywrightFailures implements Reporter {
  private suite: Suite | undefined;

  onBegin(_config: FullConfig, suite: Suite): void {
    this.suite = suite;
  }

  readonly onError = reportFileError;

  onEnd(result: FullResult): Promise<{ status: "failed" }> | undefined {
    const byProject = new Map<string, Set<string>>();
    const failed =
      this.suite
        ?.allTests()
        .filter((test) => test.outcome() === "unexpected") ?? [];
    for (const test of failed) {
      const project = test.parent.project()?.name ?? "";
      const file = relative(process.cwd(), test.location.file);
      const filter = `${literalPattern(file)}:${test.location.line}`;
      const files = byProject.get(project) ?? new Set<string>();
      files.add(filter);
      byProject.set(project, files);
    }
    for (const [project, filters] of byProject) {
      printRerun(COMMAND, [`--project=${project}`, ...filters]);
    }

    // The specs are the system lane's; the quarantined ones a run skips
    // aren't in its suite.
    let quarantined: QuarantinedResult[] = [];
    if (this.suite !== undefined) {
      quarantined = Array.from(quarantinedResults(this.suite));
    }
    reportQuarantine((file) => laneOf(file) === "system", quarantined);
    const { PB_USE_CASE_LANE: lane } = process.env;
    if (
      result.status === "passed" &&
      lane === "system" &&
      this.suite !== undefined &&
      checkUseCaseEvidence(lane, collectCaseEvidence(this.suite))
    ) {
      return Promise.resolve({ status: "failed" });
    }
    return undefined;
  }
}

export default PlaywrightFailures;
