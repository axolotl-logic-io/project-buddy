import { readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import { setInterval } from "node:timers/promises";
import { PROCESS_INFO_BUDGET } from "../../../../scripts/subprocess-budgets.ts";
import { subprocesses } from "../../test/support/subprocess-test-kit.mts";

const NEXT_SERVER_TITLE = "next-server (v";
const SHUTDOWN_TIMEOUT_MS = 5000;
const EXIT_CHECK_INTERVAL_MS = 50;

async function lockPid(webRoot: string): Promise<number | undefined> {
  try {
    // Next writes its server PID to the lock in the development output directory.
    const lock: unknown = JSON.parse(
      await readFile(join(webRoot, ".next/dev/lock"), "utf8"),
    );
    if (typeof lock === "object" && lock !== null && "pid" in lock) {
      const { pid } = lock;
      if (typeof pid === "number" && Number.isSafeInteger(pid) && pid > 1) {
        return pid;
      }
    }
  } catch (error) {
    if (
      !(
        error instanceof SyntaxError ||
        (error instanceof Error && "code" in error && error.code === "ENOENT")
      )
    ) {
      throw error;
    }
  }
  return undefined;
}

async function isCheckoutServer(
  pid: number,
  webRoot: string,
): Promise<boolean> {
  const subprocess = subprocesses(PROCESS_INFO_BUDGET);
  const pidText = pid.toString(10);
  const title = await subprocess
    .run("ps", ["-p", pidText, "-o", "command="], { allowFailure: true })
    .catch(() => undefined);
  if (
    title?.status !== 0 ||
    !title.stdout.trim().startsWith(NEXT_SERVER_TITLE)
  ) {
    return false;
  }
  const cwd = await realpath(webRoot);
  if (process.platform === "linux") {
    try {
      return (await realpath(`/proc/${pidText}/cwd`)) === cwd;
    } catch {
      return false;
    }
  }
  const result = await subprocess
    .run("lsof", ["-a", "-p", pidText, "-d", "cwd", "-Fn"], {
      allowFailure: true,
    })
    .catch(() => undefined);
  return result?.status === 0 && result.stdout.split("\n").includes(`n${cwd}`);
}

function signalServer(pid: number, signal: NodeJS.Signals | 0): boolean {
  try {
    process.kill(pid, signal);
    return true;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ESRCH") {
      return false;
    }
    throw error;
  }
}

async function stopDevelopmentServer(webRoot: string): Promise<void> {
  const pid = await lockPid(webRoot);
  // A stale lock can name a PID that now belongs to another process.
  if (pid === undefined || !(await isCheckoutServer(pid, webRoot))) {
    return;
  }
  if (!signalServer(pid, "SIGTERM")) {
    return;
  }
  console.log("Stopping this checkout's development server before npm ci...");
  const deadline = Date.now() + SHUTDOWN_TIMEOUT_MS;
  for await (const _ of setInterval(EXIT_CHECK_INTERVAL_MS)) {
    if (!signalServer(pid, 0)) {
      break;
    }
    if (Date.now() >= deadline) {
      throw new Error(
        "The development server is still shutting down. Run mise run setup again after it stops.",
      );
    }
  }
}

export { stopDevelopmentServer };
