import { basename } from "node:path";
import process from "node:process";
import type { Reporter, TestModule, TestRunEndReason } from "vitest/node";
import { literalPattern, printRerun } from "./rerun-command.ts";
import {
  reportUseCaseProblems,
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
  } else if (project.startsWith("browser")) {
    command = `mise run ${app}:test:browser`;
    args.push("--project", project);
  } else if (project !== "") {
    command = `mise run ${app}:test:repository`;
    args.push("--project", project);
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
      yield {
        titles,
        at,
        passed: test.result().state === "passed" && !test.options.fails,
      };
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
  const { PB_USE_CASE_LANE: lane } = process.env;
  if (
    reason === "passed" &&
    (lane === "repository" || lane === "browser" || lane === "server") &&
    reportUseCaseProblems(lane, collectCaseEvidence(modules))
  ) {
    process.exitCode = 1;
  }
}

class VitestFailures implements Reporter {
  readonly onTestRunEnd = reportRun;
}

export default VitestFailures;
