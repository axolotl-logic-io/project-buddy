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
import { isBrowserStressRun } from "./suite-environment.ts";
import {
  checkUseCaseEvidence,
  type UseCaseEvidence,
} from "./use-case-evidence.ts";

type PlaywrightTask =
  | "test:system"
  | "test:system-integration"
  | "test:acceptance"
  | "test:playwright-helpers";

function taskForFile(file: string): PlaywrightTask | undefined {
  if (file.startsWith("test/system/")) {
    return "test:system";
  }
  if (file.startsWith("test/system-integration/")) {
    return "test:system-integration";
  }
  if (file.startsWith("test/acceptance/")) {
    return "test:acceptance";
  }
  if (file.startsWith("test/component-integration/stable/")) {
    return "test:playwright-helpers";
  }
  return undefined;
}

function reportFileError(error: TestError): void {
  if (error.location !== undefined) {
    const file = relative(process.cwd(), error.location.file);
    const task = taskForFile(file);
    if (task !== undefined) {
      printRerun(`mise run //apps/web:${task}`, [literalPattern(file)]);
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
    const reruns = new Map<
      string,
      { task: PlaywrightTask; project: string; filters: Set<string> }
    >();
    const failed =
      this.suite
        ?.allTests()
        .filter((test) => test.outcome() === "unexpected") ?? [];
    for (const test of failed) {
      const project = test.parent.project()?.name ?? "";
      const file = relative(process.cwd(), test.location.file);
      const task = taskForFile(file);
      if (task !== undefined) {
        const filter = `${literalPattern(file)}:${test.location.line}`;
        const key = `${task}:${project}`;
        const rerun = reruns.get(key) ?? {
          task,
          project,
          filters: new Set<string>(),
        };
        rerun.filters.add(filter);
        reruns.set(key, rerun);
      }
    }
    for (const { task, project, filters } of reruns.values()) {
      let command = `mise run //apps/web:${task}`;
      if (project === "webkit" && isBrowserStressRun()) {
        command = `PB_PLAYWRIGHT_ALL_WEBKIT_TESTS=1 ${command}`;
      }
      printRerun(command, [`--project=${project}`, ...filters]);
    }

    // The quarantined specs a run skips aren't in its suite.
    let quarantined: QuarantinedResult[] = [];
    if (this.suite !== undefined) {
      quarantined = Array.from(quarantinedResults(this.suite));
    }
    const selection = processSetting("playwrightSuite");
    reportQuarantine(
      (file) =>
        laneOf(file) === "system" &&
        (selection === undefined ||
          selection === "built-site" ||
          taskForFile(file) === `test:${selection}`),
      quarantined,
    );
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
