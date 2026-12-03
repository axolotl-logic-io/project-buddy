import { describe, expect, test, vi } from "vitest";
import { matching } from "../../support/matchers.mts";
import { subprocesses } from "../../support/subprocess-test-kit.mts";

const COMMAND_FAILURE =
  /killed=false, signal=null, exit code=23.*\nstdout \(last lines\):\nsetup output\nstderr \(last lines\):\nsetup error/u;
const CANCELLED_FAILURE =
  /killed=true, signal=SIGKILL, exit code=null.*\nstdout \(last lines\):\nready\nstderr \(last lines\):\nwaiting/u;

describe("test subprocesses", () => {
  test("reports both output streams and the exit code of a failed command", async ({
    signal,
  }) => {
    const command = subprocesses().run(
      "sh",
      ["-c", "printf 'setup output\\n'; printf 'setup error\\n' >&2; exit 23"],
      { signal },
    );

    await expect(command).rejects.toMatchObject({
      code: 23,
      message: matching.stringMatching(COMMAND_FAILURE),
      stdout: "setup output\n",
      stderr: "setup error\n",
    });
  });

  test("kills a cancelled process and reports the signal and its last output", async () => {
    const controller = new AbortController();
    const child = subprocesses().start(
      "sh",
      ["-c", "printf 'waiting\\n' >&2; printf 'ready\\n'; read -r input"],
      { signal: controller.signal },
    );

    try {
      const ready = Promise.withResolvers<void>();
      child.stdout.once("data", (): void => {
        ready.resolve();
      });
      await child.whileRunning(ready.promise, "the child to be ready");
      controller.abort();

      await expect(child.finished).rejects.toMatchObject({
        code: null,
        message: matching.stringMatching(CANCELLED_FAILURE),
        stdout: "ready\n",
        stderr: "waiting\n",
      });
    } finally {
      await child.close();
    }
  });

  test("gives a subprocess the full test budget and reports it on expiry", async ({
    task,
    signal,
  }) => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout"],
      fakeNodeBuiltins: true,
    });
    try {
      const child = subprocesses().start(
        "sh",
        ["-c", "printf 'ready\\n'; read -r input"],
        { signal },
      );
      try {
        const ready = Promise.withResolvers<void>();
        child.stdout.once("data", (): void => {
          ready.resolve();
        });
        vi.advanceTimersByTime(task.timeout - 1);
        await child.whileRunning(ready.promise, "the child to be ready");

        vi.advanceTimersByTime(1);

        await expect(child.finished).rejects.toThrow(
          `subprocess reached the "${task.name}" budget (${task.timeout.toString(10)} ms) deadline`,
        );
      } finally {
        await child.close();
      }
    } finally {
      vi.useRealTimers();
    }
  });
});
