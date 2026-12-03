import { type ChildProcess, spawn } from "node:child_process";
import process from "node:process";
import type { Readable } from "node:stream";
import { clearTimeout, setTimeout } from "node:timers";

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

interface CompletedSubprocessResult extends SubprocessResult {
  readonly status: number;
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
      `${file}: ${reason} (killed=${JSON.stringify(killed)}, signal=${signal ?? "null"}, exit code=${status ?? "null"})\n` +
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
  ) => Promise<CompletedSubprocessResult>;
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
  const budget = `"${name}" budget (${timeout} ms)`;

  function launch(
    file: string,
    args: readonly string[],
    options: SubprocessOptions,
    keepStdinOpen: boolean,
  ): RunningSubprocess {
    const { cwd, env, signal, forwardOutput } = options;
    const cancellation = new AbortController();
    const child = spawn(file, args, {
      cwd,
      env,
      detached: true,
      signal: cancellation.signal,
      killSignal: "SIGKILL",
    });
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

    function cancel(reason: string): void {
      failure ??= reason;
      stop();
      cancellation.abort();
    }

    function abort(): void {
      cancel(`subprocess cancelled under the ${budget}`);
    }

    const deadline = setTimeout(() => {
      cancel(`subprocess reached the ${budget} deadline`);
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
  ): CompletedSubprocessResult {
    const { status } = result;
    if (status === null || (status !== 0 && allowFailure !== true)) {
      throw new SubprocessFailure(file, "subprocess failed", false, result);
    }
    return { ...result, status };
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
    ): Promise<CompletedSubprocessResult> => {
      const child = launch(file, args, options, false);
      return check(file, await child.finished, options.allowFailure);
    },
  };
}

export {
  createSubprocesses,
  type Subprocesses,
  type SubprocessOptions,
  type SubprocessResult,
};
