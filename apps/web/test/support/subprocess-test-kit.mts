import { TestRunner } from "vitest";
import {
  createSubprocesses,
  type Subprocesses,
} from "../../scripts/subprocesses.mts";
import { LIGHTHOUSE_RUN_BUDGET } from "./test-timeouts.mts";

function subprocesses(): Subprocesses {
  // Vitest's current test is worker-wide. Concurrent tests can overlap in
  // one worker and would otherwise pick up each other's deadlines.
  const task = TestRunner.getCurrentTest();
  if (task === undefined || task.concurrent === true) {
    throw new Error(
      "Use subprocesses inside a sequential Vitest test or its per-test hook.",
    );
  }
  return createSubprocesses(task);
}

const lighthouseSubprocess = createSubprocesses(LIGHTHOUSE_RUN_BUDGET);

export type {
  SubprocessOptions,
  SubprocessResult,
} from "../../scripts/subprocesses.mts";
export { lighthouseSubprocess, subprocesses };
