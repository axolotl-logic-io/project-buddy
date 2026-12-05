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
import { processSetting } from "../../../../scripts/node-environment.ts";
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
      laneOf(file) === "system" ||
      file.startsWith("test/component-integration/stable/")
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
    const path = relative(process.cwd(), file);
    // The same Playwright run exercises the helpers at component integration
    // level. Only system and acceptance specs supply product use-case evidence.
    if (laneOf(path) === "system") {
      yield {
        titles: titlesOf(testCase),
        at: `${path}:${line}`,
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
  private shard: FullConfig["shard"] | undefined;

  onBegin(config: FullConfig, suite: Suite): void {
    this.suite = suite;
    this.shard = config.shard;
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

    // The quarantined specs a run skips aren't in its suite.
    let quarantined: QuarantinedResult[] = [];
    if (this.suite !== undefined) {
      quarantined = Array.from(quarantinedResults(this.suite));
    }
    reportQuarantine((file) => laneOf(file) === "system", quarantined);
    const lane = processSetting("evidenceLane");
    if (
      result.status === "passed" &&
      lane === "system" &&
      this.suite !== undefined &&
      checkUseCaseEvidence(
        lane,
        collectCaseEvidence(this.suite),
        this.shard ?? undefined,
      )
    ) {
      return Promise.resolve({ status: "failed" });
    }
    return undefined;
  }
}

export default PlaywrightFailures;
