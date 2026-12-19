import { once } from "node:events";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { matching } from "../../../support/matchers.mts";
import {
  ensureScratchDirectory,
  scratchDirectory,
} from "../../../support/scratch-directory.mts";
import {
  type SubprocessOptions,
  type SubprocessResult,
  subprocesses,
} from "../../../support/subprocess-test-kit.mts";

// A case can launch the shell several times under load before releasing
// the checkout lock and checking the next launch.
const TEST_BUDGET = { name: "system test server launcher", timeout: 15_000 };

const EXECUTABLE = 0o755;
const SCRIPT = resolve("scripts/test-env/start-system-server.sh");
const RESET = "reset scripts/db/reset.ts system";
const RERUN = "mise run //apps/web:test:system";
const ONE_LAUNCH: readonly string[] = ["build", RESET, "start"];
let checkout: string;

function shellOptions(): SubprocessOptions {
  return {
    cwd: checkout,
    env: {
      PATH: `${join(checkout, "bin")}:/usr/bin:/bin`,
      NODE_ENV: "test",
    },
  };
}

// The commands the launches so far ran, sorted: a launch resets the
// database beside its build, so those two finish in either order.
function calls(): string[] {
  return readFileSync(join(checkout, "calls"), "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .sort();
}

function launch(...args: string[]): Promise<SubprocessResult> {
  return subprocesses().run("bash", [SCRIPT, ...args], shellOptions());
}

describe("start system server", () => {
  beforeEach(async () => {
    checkout = scratchDirectory("buddy-system-server");
    const bin = join(checkout, "bin");
    ensureScratchDirectory(bin);
    await subprocesses().run("git", ["init", "--quiet"], shellOptions());
    await subprocesses().run(
      "git",
      [
        "-c",
        "user.name=Buddy Test",
        "-c",
        "user.email=buddy@example.test",
        "commit",
        "--allow-empty",
        "--quiet",
        "-m",
        "Initial commit",
      ],
      shellOptions(),
    );
    writeFileSync(
      join(bin, "node"),
      `#!/bin/bash
if [[ "$1" == scripts/test-env/serve-system.ts ]]; then
  printf 'start\\n' >> calls
  if [[ -f hold ]]; then
    printf 'ready\\n'
    read -r
  fi
else
  printf '%s\\n' "reset $*" >> calls
  if [[ -f fail-reset ]]; then
    exit 23
  fi
fi
`,
      { mode: EXECUTABLE },
    );
    writeFileSync(
      join(bin, "next"),
      `#!/bin/bash
printf '%s\\n' "$1" >> calls
if [[ "$1" == build && -f fail-build ]]; then
  exit 17
fi
`,
      { mode: EXECUTABLE },
    );
  });

  afterEach(() => {
    rmSync(checkout, { recursive: true, force: true });
  });

  test.each(["SIGTERM", "SIGKILL"] satisfies NodeJS.Signals[])(
    "protects an active run and allows a later Lighthouse run after %s",
    { timeout: TEST_BUDGET.timeout },
    async (signal): Promise<void> => {
      const hold = join(checkout, "hold");
      writeFileSync(hold, "");
      const first = subprocesses().start("bash", [SCRIPT], shellOptions());
      try {
        await first.whileRunning(
          once(first.stdout, "data"),
          "the system server",
        );
        const activeCalls = calls();

        expect(activeCalls).toStrictEqual(ONE_LAUNCH);

        await expect(launch("--lighthouse")).rejects.toMatchObject({
          stderr: matching.stringContaining(
            "A system test or Lighthouse run is already running in this checkout",
          ),
        });
        await expect(launch()).rejects.toMatchObject({
          stderr: matching.stringContaining(
            "A system test or Lighthouse run is already running in this checkout",
          ),
        });
        expect(calls()).toStrictEqual(activeCalls);

        first.stop(signal);

        await expect(first.finished).resolves.toMatchObject({
          status: null,
          signal,
        });

        rmSync(hold);
        await launch("--lighthouse");

        expect(calls()).toStrictEqual([...ONE_LAUNCH, ...ONE_LAUNCH].sort());
      } finally {
        await first.close();
      }
    },
  );

  test("lets the next launch reset and build after a build failure", {
    timeout: TEST_BUDGET.timeout,
  }, async () => {
    const failure = join(checkout, "fail-build");
    writeFileSync(failure, "");

    await expect(launch()).rejects.toMatchObject({
      code: 17,
      stderr: matching.stringContaining(
        `building the site failed (exit 17).\nRERUN: ${RERUN}`,
      ),
    });
    // The failed launch exits only once its reset has stopped.
    expect(calls()).toStrictEqual(["build", RESET]);

    rmSync(failure);

    await launch();

    expect(calls()).toStrictEqual(["build", "build", RESET, RESET, "start"]);
  });

  test("starts no site after the reset fails", {
    timeout: TEST_BUDGET.timeout,
  }, async () => {
    writeFileSync(join(checkout, "fail-reset"), "");

    await expect(launch()).rejects.toMatchObject({
      code: 23,
      stderr: matching.stringContaining(
        `resetting the test database failed (exit 23).\nRERUN: ${RERUN}`,
      ),
    });
    expect(calls()).toStrictEqual(["build", RESET]);
  });
});
