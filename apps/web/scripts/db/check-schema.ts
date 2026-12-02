import { cp, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { SCHEMA_CHECK_BUDGET } from "../../../../scripts/subprocess-budgets.ts";
import { subprocesses } from "../../test/support/subprocess-test-kit.mts";

const WEB_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const NO_SCHEMA_CHANGES = /^No schema changes, nothing to migrate/mu;

async function checkSchema(): Promise<void> {
  const subprocess = subprocesses(SCHEMA_CHECK_BUDGET);
  const scratch = await mkdtemp(path.join(tmpdir(), "project-buddy-schema-"));
  try {
    const migrationsFolder = path.join(scratch, "drizzle");
    await cp(path.join(WEB_ROOT, "drizzle"), migrationsFolder, {
      recursive: true,
    });
    // Drizzle resolves schema and output paths from its working directory.
    await symlink(path.join(WEB_ROOT, "src"), path.join(scratch, "src"), "dir");
    readMigrationFiles({ migrationsFolder });

    const config = path.join(WEB_ROOT, "drizzle.config.ts");
    await subprocess.run("drizzle-kit", ["check", "--config", config], {
      cwd: scratch,
      forwardOutput: true,
    });
    const { stdout: output, stderr } = await subprocess.run(
      "drizzle-kit",
      ["generate", "--config", config],
      { cwd: scratch },
    );
    process.stderr.write(stderr);
    // Generation can exit successfully even when it cannot compare schemas.
    if (!NO_SCHEMA_CHANGES.test(output)) {
      throw new Error(
        `${output}\nSchema check failed. Update the migration history with mise run //apps/web:db:generate.`,
      );
    }
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

await checkSchema();
