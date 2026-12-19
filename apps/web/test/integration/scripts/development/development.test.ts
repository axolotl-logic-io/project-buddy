// The development commands, run from a copy of their scripts with fake
// tools, so nothing is installed or started.
import { once } from "node:events";
import {
  copyFileSync,
  existsSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { afterEach, beforeEach, describe, expect, it as test } from "vitest";
import {
  copyScratchTree,
  ensureScratchDirectory,
  scratchDirectory,
} from "../../../support/scratch-directory.mts";
import {
  type SubprocessOptions,
  type SubprocessResult,
  subprocesses,
} from "../../../support/subprocess-test-kit.mts";

const SECRET_MODE = 0o600;
const FILE_MODE_RANGE = 0o1000;
const EXECUTABLE = 0o755;
const SESSION_SETTING = /SESSION_SECRET=\S+/u;
const DEVELOPMENT_URL = /open http:\/\/localhost:(?<port>2\d{4})\./u;
// Each fake tool logs its command line to `commands` in its working folder.
const LOGGING_TOOL =
  '#!/bin/sh\nprintf "%s %s\\n" "$(basename "$0")" "$*" >> commands\n';
let root: string;
let web: string;
let bin: string;

function commandOptions(): SubprocessOptions {
  return {
    cwd: root,
    env: {
      PATH: `${bin}:/usr/bin:/bin:/usr/sbin`,
      NODE_NO_WARNINGS: "1",
      NODE_ENV: "development",
    },
  };
}

function tool(name: string, script: string): void {
  writeFileSync(join(bin, name), script, { mode: EXECUTABLE });
}

async function runTask(
  task: "setup" | "doctor",
  ...args: string[]
): Promise<SubprocessResult> {
  return await subprocesses().run(
    process.execPath,
    [join(web, `scripts/${task}.ts`), ...args],
    { ...commandOptions(), allowFailure: true },
  );
}

function logged(folder: string): string {
  const file = join(folder, "commands");
  if (!existsSync(file)) {
    return "";
  }
  return readFileSync(file, "utf8");
}

describe("development", () => {
  beforeEach(async () => {
    root = scratchDirectory("buddy-development");
    web = join(root, "apps/web");
    bin = join(root, "bin");
    ensureScratchDirectory(bin);
    ensureScratchDirectory(join(web, "scripts"));
    copyFileSync(
      resolve("scripts/subprocesses.mts"),
      join(web, "scripts/subprocesses.mts"),
    );
    ensureScratchDirectory(join(root, "scripts"));
    for (const file of ["subprocess-budgets.ts", "node-environment.ts"]) {
      copyFileSync(resolve("../../scripts", file), join(root, "scripts", file));
    }
    await copyScratchTree(
      resolve("scripts/development"),
      join(web, "scripts/development"),
    );
    await copyScratchTree(resolve("scripts/db"), join(web, "scripts/db"));
    for (const task of ["setup", "doctor", "dev"]) {
      copyFileSync(
        resolve(`scripts/${task}.ts`),
        join(web, `scripts/${task}.ts`),
      );
    }
    for (const file of ["compose.dev-db.yml", "compose.test-db.yml"]) {
      copyFileSync(resolve(file), join(web, file));
    }
    for (const name of ["docker", "npm", "mise", "next"]) {
      tool(name, LOGGING_TOOL);
    }
    const options = commandOptions();
    await subprocesses().run("git", ["init", "--quiet"], options);
    await subprocesses().run(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.test",
        "commit",
        "--quiet",
        "--allow-empty",
        "--message=start",
      ],
      options,
    );
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  describe("mise run setup", () => {
    test("installs, starts the servers, migrates and installs browsers, in order", async () => {
      const result = await runTask("setup");

      expect(result.status).toBe(0);
      expect(logged(root)).toContain("npm ci");

      const steps = logged(web)
        .split("\n")
        .filter((line) => line.startsWith("mise "));

      expect(steps).toStrictEqual([
        "mise run //apps/web:db:up",
        "mise run //apps/web:db:migrate",
        "mise run //apps/web:browsers:install",
      ]);
    });

    test("advertises the port used by the development server", async () => {
      const setup = await runTask("setup");

      expect(setup.status).toBe(0);

      const { port } = DEVELOPMENT_URL.exec(setup.stdout)?.groups ?? {};

      expect(port).toBeDefined();

      const dev = await subprocesses().run(
        process.execPath,
        ["scripts/dev.ts", "--hostname", "localhost"],
        { ...commandOptions(), cwd: web },
      );

      expect(dev.status).toBe(0);
      expect(logged(web)).toContain(
        `next dev --port ${port ?? "(not assigned)"} --hostname localhost`,
      );
    });

    test("adds local sign-in settings once and keeps them on repeat runs", async () => {
      expect((await runTask("setup")).status).toBe(0);

      const file = join(web, ".env.local");
      const original = readFileSync(file, "utf8");

      expect(original).toContain("EMAIL_TRANSPORT=outbox");
      expect(original).toMatch(SESSION_SETTING);
      expect(original).not.toContain("DATABASE_URL");
      expect(statSync(file).mode % FILE_MODE_RANGE).toBe(SECRET_MODE);

      writeFileSync(file, `${original}\n# keep my settings\n`);

      expect((await runTask("setup")).status).toBe(0);
      expect(readFileSync(file, "utf8")).toBe(
        `${original}\n# keep my settings\n`,
      );
    });

    test("fills missing settings without replacing or printing existing values", async () => {
      const file = join(web, ".env.local");
      const original =
        "# existing configuration\nSESSION_SECRET=existing-local-session-value\nEMAIL_OUTBOX_DIR=custom-outbox\nEMAIL_TRANSPORT=\n";
      writeFileSync(file, original);
      const result = await runTask("setup");

      expect(result.status).toBe(0);

      const updated = readFileSync(file, "utf8");

      expect(updated.startsWith(original)).toBe(true);
      expect(updated).toContain("EMAIL_TRANSPORT=outbox");
      expect(updated).not.toContain(
        "EMAIL_OUTBOX_DIR=test-results/dev-email-outbox",
      );
      expect(result.stdout).not.toContain("existing-local-session-value");
    });

    // `mise run dev` always serves this branch's database, so a DATABASE_URL
    // pulled from Vercel is harmless and stays as it was.
    test("leaves a pulled DATABASE_URL alone and never prints it", async () => {
      const file = join(web, ".env.local");
      const contents =
        '# pulled configuration\nDATABASE_URL="postgres://example.invalid/project"\nSESSION_SECRET=kept\n';
      writeFileSync(file, contents);
      const result = await runTask("setup");

      expect(result.status).toBe(0);

      const updated = readFileSync(file, "utf8");

      expect(updated.startsWith(contents)).toBe(true);
      expect(updated.slice(contents.length)).not.toContain("SESSION_SECRET=");
      expect(result.stdout).not.toContain("example.invalid");
    });

    test("stops the checkout's development server before reinstalling dependencies", async () => {
      const devOutput = join(web, ".next/dev");
      ensureScratchDirectory(devOutput);
      const server = subprocesses().start(
        process.execPath,
        [
          "-e",
          `process.title = "next-server (v0.0.0)";
        require("node:fs").writeFileSync(".next/dev/lock", JSON.stringify({ pid: process.pid }));
        process.on("SIGTERM", () => {
          require("node:fs").writeFileSync(".next/dev/stopped", "");
          process.exit(0);
        });
        console.log("ready");
        setInterval(() => {}, 1000);`,
        ],
        { cwd: web },
      );
      try {
        await server.whileRunning(
          once(server.stdout, "data"),
          "the development server",
        );
        tool(
          "npm",
          '#!/bin/sh\nif [ "$1" = ci ]; then test -f apps/web/.next/dev/stopped; fi\n',
        );
        await subprocesses().run(
          process.execPath,
          [join(web, "scripts/setup.ts")],
          commandOptions(),
        );

        await expect(server.finished).resolves.toMatchObject({
          status: 0,
          signal: null,
        });
      } finally {
        await server.close();
      }
    });

    test("rejects arguments before changing anything", async () => {
      const result = await runTask("setup", "--hosted");

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Usage: mise run setup");
      expect(existsSync(join(web, ".env.local"))).toBe(false);
      expect(logged(root)).toBe("");
      expect(logged(web)).toBe("");
    });

    test("stops on a failed dependency install before starting the servers", async () => {
      tool("npm", '#!/bin/sh\nif [ "$1" = ci ]; then exit 1; fi\n');
      const result = await runTask("setup");

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Dependency install");
      expect(logged(web)).not.toContain("mise ");
    });

    test("stops when the development database can't be migrated", async () => {
      tool(
        "mise",
        `#!/bin/sh\nif [ "$2" = //apps/web:db:migrate ]; then exit 1; fi\n${LOGGING_TOOL.slice("#!/bin/sh\n".length)}`,
      );
      const result = await runTask("setup");

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Development database");
      expect(logged(web)).not.toContain("browsers:install");
    });

    test("stops at the database servers, showing why they didn't start", async () => {
      tool(
        "mise",
        `#!/bin/sh\nif [ "$2" = //apps/web:db:up ]; then echo "Port 5433 is held by postgres (PID 13047)." >&2; exit 1; fi\n${LOGGING_TOOL.slice("#!/bin/sh\n".length)}`,
      );
      const result = await runTask("setup");

      expect(result.status).toBe(1);
      expect(result.stderr).toContain(
        "Port 5433 is held by postgres (PID 13047).",
      );
      expect(logged(web)).not.toContain("db:migrate");
    });

    test("reports a stopped Docker engine without creating configuration", async () => {
      tool("docker", "#!/bin/sh\nexit 1\n");
      const setup = await runTask("setup");

      expect(setup.status).toBe(1);
      expect(setup.stderr).toContain("Docker engine");
      expect(existsSync(join(web, ".env.local"))).toBe(false);
    });
  });

  describe("mise run doctor", () => {
    test("collects configuration and dependency problems without changing anything", async () => {
      tool("docker", "#!/bin/sh\nexit 1\n");
      tool("lsof", "#!/bin/sh\nexit 1\n");
      const result = await runTask("doctor");

      expect(result.status).toBe(1);

      const output = result.stdout;

      expect(output).toContain("FAIL: Docker engine");
      expect(output).toContain(
        "FAIL: The test database server needs Docker, which isn't running. Start Docker, then run mise run //apps/web:db:up. Don't start a PostgreSQL server of your own in its place",
      );
      expect(output).toContain("FAIL: Workspace dependencies");
      expect(output).toContain("SESSION_SECRET");
      expect(output).toContain("EMAIL_TRANSPORT=outbox");
      expect(output).toContain("SKIP: The database check");
      expect(existsSync(join(web, ".env.local"))).toBe(false);
      expect(logged(root)).not.toContain("npm ci");
      expect(logged(web)).not.toContain("mise ");
    });

    test("names the process and PID holding a database server's port, and how to free it", async () => {
      tool(
        "lsof",
        '#!/bin/sh\ncase "$*" in *-iTCP:5433*) printf "p13047\\n" ;; esac\n',
      );
      tool(
        "ps",
        '#!/bin/sh\nprintf "/private/tmp/pb-postgres/bin/postgres\\n"\n',
      );
      const result = await runTask("doctor");

      expect(result.status).toBe(1);

      const output = result.stdout;

      expect(output).toContain(
        "FAIL: Port 5433, which the test database server needs, is held by /private/tmp/pb-postgres/bin/postgres (PID 13047)",
      );
      expect(output).toContain("kill 13047");
      expect(logged(web)).not.toContain("compose --file");
    });

    test("reports a database server's stopped container, changing nothing", async () => {
      tool(
        "docker",
        `#!/bin/sh\n${LOGGING_TOOL.slice("#!/bin/sh\n".length)}case "$*" in *project=drudgery-downfall-test-db*) echo "drudgery-downfall-test-db-postgres-1|exited|Exited (1) 2 hours ago" ;; *project=drudgery-downfall-dev-db*) echo "drudgery-downfall-dev-db-postgres-1|running|Up 2 hours (healthy)" ;; esac\n`,
      );
      tool("lsof", "#!/bin/sh\nexit 1\n");
      const result = await runTask("doctor");

      expect(result.status).toBe(1);

      const output = result.stdout;

      expect(output).toContain(
        "OK: The development database server's Compose container is up",
      );
      expect(output).toContain(
        "FAIL: The test database server's container drudgery-downfall-test-db-postgres-1 has stopped (Exited (1) 2 hours ago). Run mise run //apps/web:db:up to recreate it.",
      );
      expect(logged(web)).not.toContain("compose --file");
    });
  });
});
