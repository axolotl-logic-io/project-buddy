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
const PORT = "31000";
const SCRIPT = resolve("scripts/test-env/start-system-server.sh");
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
    '#!/bin/bash\nprintf "%s\\n" "reset $*" >> calls\n',
    { mode: EXECUTABLE },
  );
  writeFileSync(
    join(bin, "next"),
    `#!/bin/bash
printf '%s\\n' "$1" >> calls
if [[ "$1" == build && -f fail-build ]]; then
  exit 17
fi
if [[ "$1" == start && "$3" == ${PORT} ]]; then
  printf 'ready\\n'
  read -r
fi
`,
    { mode: EXECUTABLE },
  );
});

afterEach(() => {
  rmSync(checkout, { recursive: true, force: true });
});

function calls(): string {
  return readFileSync(join(checkout, "calls"), "utf8");
}

function launch(...args: string[]): ReturnType<typeof execFileAsync> {
  return execFileAsync("bash", [SCRIPT, "31001", ...args], shellOptions());
}

test.each(["SIGTERM", "SIGKILL"] satisfies NodeJS.Signals[])(
  "protects an active run and allows a later audit after %s",
  async (signal): Promise<void> => {
    const first = spawn("bash", [SCRIPT, PORT], {
      ...shellOptions(),
      stdio: "pipe",
    });
    const exited = once(first, "close");
    try {
      await once(first.stdout, "data", {
        signal: AbortSignal.timeout(COMMAND_TIMEOUT_MS),
      });
      const activeCalls = calls();
      expect(activeCalls).toBe(
        "reset scripts/db/reset.ts system\nbuild\nstart\n",
      );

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
      expect(calls()).toBe(activeCalls);

      first.kill(signal);
      await expect(exited).resolves.toEqual([null, signal]);

      await launch("--audit");
      expect(calls()).toBe(activeCalls.repeat(2));
    } finally {
      first.kill("SIGKILL");
      await exited;
    }
  },
);

test("lets the next launch reset and build after a build failure", async () => {
  const failure = join(checkout, "fail-build");
  writeFileSync(failure, "");
  await expect(launch()).rejects.toMatchObject({ code: 17 });
  rmSync(failure);

  await launch();
  expect(calls()).toBe(
    "reset scripts/db/reset.ts system\nbuild\nreset scripts/db/reset.ts system\nbuild\nstart\n",
  );
});
