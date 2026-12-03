import { copyFile, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { openPool } from "@/db/client.ts";
import { HTTP_STATUS } from "@/http-status.ts";
import { scratchDatabase } from "../../../../scripts/db/database-names.ts";
import {
  dropDatabase,
  resetDatabase,
} from "../../../../scripts/db/local-databases.ts";
import { migrationState } from "../../../../scripts/db/migrations.ts";
import { matching } from "../../../support/matchers.mts";
import {
  ensureScratchDirectory,
  scratchDirectory,
} from "../../../support/scratch-directory.mts";
import {
  type SubprocessResult,
  subprocesses,
} from "../../../support/subprocess-test-kit.mts";
import {
  parseWorkflow,
  stepOf,
  textAt,
} from "../../release-config-test-kit.ts";
import {
  CANDIDATE_HOST,
  PRODUCTION_HOST,
  serveReleaseVercel,
} from "./release-vercel-test-kit.ts";

const ROOT = fileURLToPath(new URL("../../../../../../", import.meta.url));
const ISOLATION_MESSAGE = /Isolate production database access/u;
const UNKNOWN_HISTORY = /could not verify the applied migration history/u;
const MIGRATION_FAILURE = /Applying the pending migrations failed/u;
const GATE_FAILURE = /curl:.*400/u;

// Only the host transport changes. Real curl sends the method, headers, JSON
// and probe to the same local Vercel service for the whole release.
const LOCAL_CURL = `#!/usr/bin/env bash
set -euo pipefail
args=()
while [ "$#" -gt 1 ]; do
  args+=("$1")
  shift
done
case "$1" in
  https://*) exec /usr/bin/curl "\${args[@]}" "$LOCAL_VERCEL/\${1#https://}" ;;
  *) exit 1 ;;
esac
`;

async function releaseStep(id: string): Promise<string> {
  const workflow = parseWorkflow(
    await readFile(join(ROOT, ".github/workflows/release.yml"), "utf8"),
  );
  const step = stepOf(workflow, "release", "id", id);
  return textAt(step, "run");
}

async function writeMigrations(
  folder: string,
  includePending: boolean,
): Promise<void> {
  ensureScratchDirectory(join(folder, "meta"));
  const entries = [{ tag: "0000_notes", when: 1, breakpoints: true }];
  await writeFile(
    join(folder, "0000_notes.sql"),
    "create table release_notes (body text not null)",
  );
  if (includePending) {
    entries.push({ tag: "0001_nonempty", when: 2, breakpoints: true });
    await writeFile(
      join(folder, "0001_nonempty.sql"),
      "alter table release_notes add constraint release_notes_nonempty check (body <> '')",
    );
  }
  await writeFile(
    join(folder, "meta", "_journal.json"),
    JSON.stringify({ entries }),
  );
}

describe("Release migration", () => {
  test("a full retry after promotion keeps the gate closed until pending migrations apply", async ({
    signal,
  }) => {
    const subprocess = subprocesses();
    const migrate = await releaseStep("migrate");
    const root = scratchDirectory("pb-release");
    const database = scratchDatabase("release_retry");
    const pool = openPool(database.url);
    try {
      const bin = join(root, "bin");
      const web = join(root, "apps/web");
      const migrations = join(web, "drizzle");
      ensureScratchDirectory(bin);
      await writeFile(join(bin, "curl"), LOCAL_CURL, { mode: 0o755 });
      await writeMigrations(migrations, false);
      await writeFile(
        join(web, "vercel.json"),
        '{"functions":{"src/app/**/*":{"maxDuration":0}}}',
      );
      ensureScratchDirectory(join(root, ".github"));
      await symlink(
        join(ROOT, ".github/scripts"),
        join(root, ".github/scripts"),
      );
      await symlink(join(ROOT, "apps/web/scripts"), join(web, "scripts"));
      await copyFile(join(ROOT, "apps/web/mise.toml"), join(web, "mise.toml"));

      async function git(...args: string[]): Promise<string> {
        const { stdout } = await subprocess.run("git", args, {
          cwd: root,
          signal,
        });
        return stdout.trim();
      }

      async function commitSubject(subject: string): Promise<void> {
        await git("add", "apps/web");
        await git(
          "-c",
          "user.name=Release Test",
          "-c",
          "user.email=release@example.test",
          "-c",
          "commit.gpgsign=false",
          "-c",
          "core.hooksPath=/dev/null",
          "commit",
          "--quiet",
          "-m",
          subject,
        );
      }

      await git("init", "--quiet");
      await commitSubject("Live");

      const live = { id: "dpl_live", sha: await git("rev-parse", "HEAD") };
      const candidateId = "dpl_candidate";
      await using vercel = await serveReleaseVercel(live, candidateId);

      const probe = await fetch(
        new URL(`/${PRODUCTION_HOST}/login`, vercel.origin),
        { signal },
      );

      expect(probe.status).toBe(HTTP_STATUS.notFound);

      const { NODE_ENV, PATH } = process.env;
      const env = {
        DEPLOYMENT_URL: CANDIDATE_HOST,
        GITHUB_OUTPUT: join(root, "output"),
        LOCAL_VERCEL: vercel.origin,
        NODE_ENV,
        PATH: [bin, PATH].join(delimiter),
        PRODUCTION_HOST,
        RELEASE_GATE_DRAIN_PADDING_SECONDS: "0",
        RELEASE_GATE_POLL_ATTEMPTS: "1",
        RELEASE_GATE_POLL_DELAY_SECONDS: "0",
        VERCEL_AUTOMATION_BYPASS_SECRET: "test-bypass",
        VERCEL_ORG_ID: "test-team",
        VERCEL_RELEASE_CONFIG_ID: "test-config",
        VERCEL_RELEASE_CONFIG_TOKEN: "test-config-token",
        VERCEL_TOKEN: "test-token",
      };

      function runMigration(
        isolated = "true",
        databaseUrl = database.url,
        allowFailure = false,
      ): Promise<SubprocessResult> {
        return subprocess.run("bash", ["-c", migrate], {
          cwd: web,
          allowFailure,
          env: {
            ...env,
            DATABASE_URL: databaseUrl,
            MISE_TRUSTED_CONFIG_PATHS: root,
            PRODUCTION_DATABASE_ISOLATED: isolated,
          },
          signal,
        });
      }

      async function gate(
        id: string,
        deploymentId: string,
        allowFailure = false,
      ): Promise<SubprocessResult> {
        return await subprocess.run("bash", ["-c", await releaseStep(id)], {
          cwd: root,
          env: { ...env, DEPLOYMENT_ID: deploymentId },
          allowFailure,
          signal,
        });
      }

      await resetDatabase(database, migrations);
      await pool.query("insert into release_notes values ('')");
      await writeMigrations(migrations, true);
      await commitSubject("Candidate");
      const candidate = {
        id: candidateId,
        sha: await git("rev-parse", "HEAD"),
      };

      await gate("close", candidateId);
      vercel.promote(candidate);

      await expect(
        runMigration("true", database.url, true),
      ).resolves.toMatchObject({
        status: 1,
        stderr: matching.stringMatching(MIGRATION_FAILURE),
      });
      await expect(migrationState(database.url, migrations)).resolves.toBe(
        "pending",
      );
      expect(vercel.gate()).toBe("closed:dpl_candidate");

      // A full retry builds a new deployment of the commit already live.
      const retryId = "dpl_retry";
      vercel.stage(retryId);
      await gate("close", retryId);
      vercel.promote({ ...candidate, id: retryId });
      const unavailable = scratchDatabase("release_absent");

      await expect(
        runMigration("true", unavailable.url, true),
      ).resolves.toMatchObject({
        status: 1,
        stderr: matching.stringMatching(UNKNOWN_HISTORY),
      });
      expect(vercel.gate()).toBe("closed:dpl_retry");
      await expect(
        runMigration("false", database.url, true),
      ).resolves.toMatchObject({
        status: 1,
        stderr: matching.stringMatching(ISOLATION_MESSAGE),
      });
      expect(vercel.gate()).toBe("closed:dpl_retry");

      await pool.query("update release_notes set body = 'kept'");
      await runMigration();

      await expect(
        pool.query("insert into release_notes values ('')"),
      ).rejects.toMatchObject({
        code: "23514",
        constraint: "release_notes_nonempty",
      });
      await expect(migrationState(database.url, migrations)).resolves.toBe(
        "current",
      );
      expect(
        (await pool.query("select body from release_notes")).rows,
      ).toStrictEqual([{ body: "kept" }]);
      expect(vercel.gate()).toBe("closed:dpl_retry");

      vercel.rejectNextUpdate();

      await expect(gate("verify", retryId, true)).resolves.toMatchObject({
        status: 22,
        stderr: matching.stringMatching(GATE_FAILURE),
      });
      expect(vercel.gate()).toBe("closed:dpl_retry");

      await gate("verify", retryId);

      expect(vercel.gate()).toBe("verify:dpl_retry");

      await gate("reopen", retryId);

      expect(vercel.gate()).toBe("open:dpl_retry");

      // Once applied, the same release requires no migration permission.
      await expect(runMigration("false")).resolves.toMatchObject({
        stdout: matching.stringContaining("already applied"),
      });
    } finally {
      await pool.end();
      await Promise.all([
        dropDatabase(database),
        rm(root, { recursive: true, force: true }),
      ]);
    }
  });
});
