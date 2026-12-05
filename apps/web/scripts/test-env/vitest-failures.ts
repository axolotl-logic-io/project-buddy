import { basename } from "node:path";
import process from "node:process";
import type { Reporter, TestModule, TestRunEndReason } from "vitest/node";
import { processSetting } from "../../../../scripts/node-environment.ts";
import {
  QUARANTINE_TAG,
  type QuarantinedResult,
  reportQuarantine,
} from "./quarantine.mts";
import { literalPattern, printRerun } from "./rerun-command.mts";
import {
  checkUseCaseEvidence,
  type UseCaseEvidence,
} from "./use-case-evidence.ts";

function reportModule(module: TestModule): void {
  const failed = Array.from(module.children.allTests("failed"));
  const moduleFailed = module.errors().length > 0;
  if (!moduleFailed && failed.length === 0) {
    return;
  }

  const project = module.project.name;
  const app = `//apps/${basename(process.cwd())}`;
  let command = `mise run ${app}:test`;
  const args = [module.relativeModuleId];
  if (project === "server") {
    command = `mise run ${app}:test:server`;
  } else if (project.startsWith("ui-integration")) {
    command = `mise run ${app}:test:ui-integration`;
    args.push(
      "--project",
      project,
      "--browser",
      module.project.config.browser.name,
    );
  } else if (project !== "") {
    command = `mise run ${app}:test:repository`;
    args.push("--project", project);
  }

  const seed = module.project.vitest.getSeed();
  if (seed !== null) {
    // A test can fail because of an earlier test in the same shuffled file.
    printRerun(command, [
      ...args,
      "--sequence.shuffle",
      `--sequence.seed=${seed}`,
    ]);
    return;
  }

  if (failed.length > 0) {
    const names = failed.map((test) => literalPattern(test.fullName));
    printRerun(command, [
      ...args,
      "--testNamePattern",
      `^(?:${names.join("|")})$`,
    ]);
  }
  if (moduleFailed) {
    printRerun(command, args);
  }
}

function* collectCaseEvidence(
  modules: readonly TestModule[],
): Generator<UseCaseEvidence> {
  for (const module of modules) {
    const at = module.relativeModuleId;
    for (const suite of module.children.allSuites()) {
      // Check even empty groups for unknown slugs.
      yield { titles: [suite.name], at, passed: false };
    }
    for (const test of module.children.allTests()) {
      const titles = [test.name];
      for (
        let group = test.parent;
        group.type === "suite";
        group = group.parent
      ) {
        titles.push(group.name);
      }
      const { state } = test.result();
      yield {
        titles,
        at,
        passed: state === "passed" && !test.options.fails,
        skippedAsQuarantined:
          state === "skipped" && test.tags.includes(QUARANTINE_TAG),
      };
    }
  }
}

function* quarantinedResults(
  modules: readonly TestModule[],
): Generator<QuarantinedResult> {
  for (const module of modules) {
    for (const test of module.children.allTests()) {
      if (test.tags.includes(QUARANTINE_TAG)) {
        const { state } = test.result();
        let result: QuarantinedResult["state"] = "skipped";
        if (state === "passed" || state === "failed") {
          result = state;
        }
        yield {
          file: module.relativeModuleId,
          test: test.fullName,
          state: result,
        };
      }
    }
  }
}

function reportRun(
  modules: readonly TestModule[],
  _errors: readonly unknown[],
  reason: TestRunEndReason,
): void {
  for (const module of modules) {
    reportModule(module);
  }
  const files = new Set(modules.map((module) => module.relativeModuleId));
  reportQuarantine(
    (file) => files.has(file),
    Array.from(quarantinedResults(modules)),
  );
  const lane = processSetting("evidenceLane");
  if (
    reason === "passed" &&
    (lane === "repository" || lane === "browser" || lane === "server") &&
    checkUseCaseEvidence(lane, collectCaseEvidence(modules))
  ) {
    process.exitCode = 1;
  }
}

class VitestFailures implements Reporter {
  readonly onTestRunEnd = reportRun;
}

export default VitestFailures;
