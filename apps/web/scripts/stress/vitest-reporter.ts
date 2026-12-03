// The stress harness's Vitest reporter (scripts/stress/container.sh adds it
// to a lane's run). Vitest's own json reporter leaves out which project,
// such as "browser (webkit)", ran a file, so this one writes every test's
// project, outcome, duration and errors, and the run's unhandled errors, to
// the file STRESS_VITEST_REPORT names (read by scripts/stress/results.ts).
// The runner mounts this reporter and its Node environment reader from the
// launcher checkout, so they work against older commits.
import { writeFile } from "node:fs/promises";
import { inspect } from "node:util";
import type { Reporter, TestModule } from "vitest/node";
import { processSetting } from "../../../../scripts/node-environment.ts";

interface ReportedError {
  readonly message: string;
  readonly stack: string | null;
}

// A thrown value as Vitest serialises it.
function reportedError(error: unknown): ReportedError {
  if (typeof error === "string") {
    return { message: error, stack: null };
  }
  if (typeof error === "object" && error !== null) {
    let stackText: string | null = null;
    if ("stack" in error && typeof error.stack === "string") {
      stackText = error.stack;
    }
    if ("message" in error && typeof error.message === "string") {
      return { message: error.message, stack: stackText };
    }
    return {
      message: "Vitest reported an object without an error message.",
      stack: stackText,
    };
  }
  return { message: inspect(error), stack: null };
}

function moduleTests(module: TestModule): unknown[] {
  const tests: unknown[] = Array.from(module.children.allTests(), (test) => ({
    project: module.project.name,
    file: module.relativeModuleId,
    name: test.fullName,
    state: test.result().state,
    durationMs: test.diagnostic()?.duration ?? 0,
    errors: (test.result().errors ?? []).map(reportedError),
  }));
  if (module.errors().length > 0) {
    tests.push({
      project: module.project.name,
      file: module.relativeModuleId,
      name: "(file)",
      state: "failed",
      durationMs: module.diagnostic().duration,
      errors: module.errors().map(reportedError),
    });
  }
  return tests;
}

async function writeReport(
  modules: readonly TestModule[],
  errors: readonly unknown[],
): Promise<void> {
  const file = processSetting("stressVitestReport");
  if (file === undefined) {
    return;
  }
  await writeFile(
    file,
    JSON.stringify({
      tests: modules.flatMap(moduleTests),
      unhandledErrors: errors.map(reportedError),
    }),
  );
}

class StressReporter implements Reporter {
  readonly onTestRunEnd = writeReport;
}

export default StressReporter;
