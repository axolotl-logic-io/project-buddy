import { relative } from "node:path";
import process from "node:process";
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestError,
} from "@playwright/test/reporter";
import { literalPattern, printRerun } from "./rerun-command.ts";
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

function* collectCaseEvidence(suite: Suite): Generator<UseCaseEvidence> {
  for (const testCase of suite.allTests()) {
    const titles = [testCase.title];
    for (
      let group: Suite | undefined = testCase.parent;
      group?.type === "describe";
      group = group.parent
    ) {
      titles.push(group.title);
    }
    const { file, line } = testCase.location;
    yield {
      titles,
      at: `${relative(process.cwd(), file)}:${line}`,
      passed:
        testCase.expectedStatus === "passed" &&
        testCase.results.some(({ status }) => status === "passed"),
    };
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
