import {
  execFile,
  execFileSync,
  type SpawnOptions,
  spawn,
} from "node:child_process";
import { once } from "node:events";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, test } from "vitest";

const COMMAND_TIMEOUT_MS = 3000;
const EXECUTABLE = 0o755;
const SCRIPT = resolve("scripts/test-env/start-system-server.sh");
const RESET = "reset scripts/db/reset.ts system";
const RERUN = "mise run //apps/web:test:system";
const ONE_LAUNCH: readonly string[] = ["build", RESET, "start"];
const execFileAsync = promisify(execFile);
let checkout: string;

function shellOptions(): SpawnOptions {
  return {
    cwd: checkout,
    env: {
      PATH: `${join(checkout, "bin")}:/usr/bin:/bin`,
      NODE_ENV: "test",
    },
    timeout: COMMAND_TIMEOUT_MS,
  };
}

beforeEach(() => {
  checkout = mkdtempSync(join(tmpdir(), "buddy-system-server-"));
  const bin = join(checkout, "bin");
  mkdirSync(bin);
  execFileSync("git", ["init", "--quiet"], shellOptions());
  execFileSync(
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

// The commands the launches so far ran, sorted: a launch resets the
// database beside its build, so those two finish in either order.
function calls(): string[] {
  return readFileSync(join(checkout, "calls"), "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .sort();
}

function launch(...args: string[]): ReturnType<typeof execFileAsync> {
  return execFileAsync("bash", [SCRIPT, ...args], shellOptions());
}

test.each(["SIGTERM", "SIGKILL"] satisfies NodeJS.Signals[])(
  "protects an active run and allows a later audit after %s",
  async (signal): Promise<void> => {
    const hold = join(checkout, "hold");
    writeFileSync(hold, "");
    const first = spawn("bash", [SCRIPT], {
      ...shellOptions(),
      stdio: "pipe",
    });
    const exited = once(first, "close");
    try {
      await once(first.stdout, "data", {
        signal: AbortSignal.timeout(COMMAND_TIMEOUT_MS),
      });
      const activeCalls = calls();
      expect(activeCalls).toEqual(ONE_LAUNCH);

      await expect(launch("--audit")).rejects.toMatchObject({
        stderr: expect.stringContaining(
          "A system test or audit is already running in this checkout",
        ),
      });
      await expect(launch()).rejects.toMatchObject({
        stderr: expect.stringContaining(
          "A system test or audit is already running in this checkout",
        ),
      });
      expect(calls()).toEqual(activeCalls);

      first.kill(signal);
      await expect(exited).resolves.toEqual([null, signal]);

      rmSync(hold);
      await launch("--audit");
      expect(calls()).toEqual([...ONE_LAUNCH, ...ONE_LAUNCH].sort());
    } finally {
      first.kill("SIGKILL");
      await exited;
    }
  },
);

test("lets the next launch reset and build after a build failure", async () => {
  const failure = join(checkout, "fail-build");
  writeFileSync(failure, "");
  await expect(launch()).rejects.toMatchObject({
    code: 17,
    stderr: expect.stringContaining(`RERUN: ${RERUN}`),
  });
  // The failed launch exits only once its reset has stopped.
  expect(calls()).toEqual(["build", RESET]);
  rmSync(failure);

  await launch();
  expect(calls()).toEqual(["build", "build", RESET, RESET, "start"]);
});

test("starts no site after the reset fails", async () => {
  writeFileSync(join(checkout, "fail-reset"), "");
  await expect(launch()).rejects.toMatchObject({
    code: 23,
    stderr: expect.stringContaining(`RERUN: ${RERUN}`),
  });
  expect(calls()).toEqual(["build", RESET]);
});
