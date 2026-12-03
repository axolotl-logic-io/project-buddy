import { type ChildProcess, spawn } from "node:child_process";
import process from "node:process";
import type { Readable } from "node:stream";
import { TestRunner } from "vitest";
import { AUDIT_RUN_BUDGET } from "./test-timeouts.mts";

const OUTPUT_LINES = 20;
const MAX_BUFFER_BYTES = 1_048_576;

interface SubprocessOptions {
  readonly cwd?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly allowFailure?: boolean;
  readonly signal?: AbortSignal;
  readonly forwardOutput?: boolean;
}

interface SubprocessResult {
  readonly status: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stderr: string;
}

class SubprocessFailure extends Error {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;

  constructor(
    file: string,
    reason: string,
    killed: boolean,
    result: SubprocessResult,
  ) {
    const { status, signal, stdout, stderr } = result;
    super(
      `${file}: ${reason} (killed=${JSON.stringify(killed)}, signal=${signal ?? "null"}, exit code=${status?.toString(10) ?? "null"})\n` +
        `stdout (last lines):\n${outputTail(stdout)}\nstderr (last lines):\n${outputTail(stderr)}`,
    );
    this.code = status;
    this.stdout = stdout;
    this.stderr = stderr;
  }
}

function outputTail(output: string): string {
  return (
    output.trimEnd().split("\n").slice(-OUTPUT_LINES).join("\n") || "(empty)"
  );
}

// Shells and tools such as mise can leave descendants holding pipes or locks.
function killGroup(child: ChildProcess, signal: NodeJS.Signals): boolean {
  const { pid } = child;
  if (pid === undefined) {
    return false;
  }
  try {
    return process.kill(-pid, signal);
  } catch (error) {
    if (error instanceof Error && "code" in error) {
      if (error.code === "ESRCH") {
        return false;
      }
      // macOS can report EPERM for a group whose last member just exited.
      if (error.code === "EPERM") {
        return child.kill(signal);
      }
    }
    throw error;
  }
}

interface RunningSubprocess {
  readonly stdout: Readable;
  readonly finished: Promise<SubprocessResult>;
  readonly whileRunning: <T>(
    work: Promise<T>,
    description: string,
  ) => Promise<T>;
  readonly stop: (signal?: NodeJS.Signals) => boolean;
  readonly close: () => Promise<void>;
}

interface Subprocesses {
  readonly run: (
    file: string,
    args: readonly string[],
    options?: SubprocessOptions,
  ) => Promise<SubprocessResult>;
  readonly start: (
    file: string,
    args: readonly string[],
    options?: SubprocessOptions,
  ) => RunningSubprocess;
}

interface SubprocessBudget {
  readonly name: string;
  readonly timeout: number;
}

// Bind the subprocess deadline to the owning test or lane. Successful waits
// always end on process output or exit.
function createSubprocesses({ name, timeout }: SubprocessBudget): Subprocesses {
  const budget = `"${name}" budget (${timeout.toString(10)} ms)`;

  function launch(
    file: string,
    args: readonly string[],
    options: SubprocessOptions,
    keepStdinOpen: boolean,
  ): RunningSubprocess {
    const { cwd, env, signal, forwardOutput } = options;
    const child = spawn(file, args, { cwd, env, detached: true });
    if (!keepStdinOpen) {
      child.stdin.end();
    }
    let closed = false;
    let stdout = "";
    let stderr = "";
    let killed = false;
    let failure: string | undefined;
    child.stdout.setEncoding("utf8").on("data", (chunk: string): void => {
      stdout = (stdout + chunk).slice(-MAX_BUFFER_BYTES);
      if (forwardOutput === true) {
        process.stdout.write(chunk);
      }
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string): void => {
      stderr = (stderr + chunk).slice(-MAX_BUFFER_BYTES);
      if (forwardOutput === true) {
        process.stderr.write(chunk);
      }
    });

    function stop(exitSignal: NodeJS.Signals = "SIGKILL"): boolean {
      const sent = !closed && killGroup(child, exitSignal);
      killed ||= sent;
      return sent;
    }

    function abort(): void {
      failure ??= `subprocess cancelled under the ${budget}`;
      stop();
    }

    const deadline = setTimeout(() => {
      failure ??= `subprocess reached the ${budget} deadline`;
      stop();
    }, timeout);
    const exit = new Promise<SubprocessResult>((resolve) => {
      child.on("error", (error): void => {
        failure ??= error.message;
      });
      child.once("close", (status, exitSignal): void => {
        closed = true;
        clearTimeout(deadline);
        signal?.removeEventListener("abort", abort);
        resolve({ status, signal: exitSignal, stdout, stderr });
      });
    });
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted === true) {
      abort();
    }
    const finished = exit.then((result) => {
      if (failure !== undefined) {
        throw new SubprocessFailure(file, failure, killed, result);
      }
      return result;
    });
    finished.catch(() => undefined);

    return {
      stdout: child.stdout,
      finished,
      whileRunning: async <T,>(
        work: Promise<T>,
        description: string,
      ): Promise<T> =>
        await Promise.race([
          work,
          finished.then((result) => {
            throw new SubprocessFailure(
              file,
              `exited while waiting for ${description}`,
              killed,
              result,
            );
          }),
        ]),
      stop,
      close: async (): Promise<void> => {
        stop();
        await exit;
      },
    };
  }

  function check(
    file: string,
    result: SubprocessResult,
    allowFailure: boolean | undefined,
  ): SubprocessResult {
    if (
      result.status === null ||
      (result.status !== 0 && allowFailure !== true)
    ) {
      throw new SubprocessFailure(file, "subprocess failed", false, result);
    }
    return result;
  }

  return {
    start: (
      file: string,
      args: readonly string[],
      options: SubprocessOptions = {},
    ): RunningSubprocess => launch(file, args, options, true),
    run: async (
      file: string,
      args: readonly string[],
      options: SubprocessOptions = {},
    ): Promise<SubprocessResult> => {
      const child = launch(file, args, options, false);
      return check(file, await child.finished, options.allowFailure);
    },
  };
}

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

const auditSubprocess = createSubprocesses(AUDIT_RUN_BUDGET);

export {
  auditSubprocess,
  type SubprocessOptions,
  type SubprocessResult,
  subprocesses,
};
