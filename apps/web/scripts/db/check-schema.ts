import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readMigrationFiles } from "drizzle-orm/migrator";

const WEB_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const NO_SCHEMA_CHANGES = /^No schema changes, nothing to migrate/mu;

function checkSchema(): void {
  const scratch = mkdtempSync(path.join(tmpdir(), "project-buddy-schema-"));
  try {
    const migrationsFolder = path.join(scratch, "drizzle");
    cpSync(path.join(WEB_ROOT, "drizzle"), migrationsFolder, {
      recursive: true,
    });
    // Drizzle resolves schema and output paths from its working directory.
    symlinkSync(path.join(WEB_ROOT, "src"), path.join(scratch, "src"), "dir");
    readMigrationFiles({ migrationsFolder });

    const config = path.join(WEB_ROOT, "drizzle.config.ts");
    execFileSync("drizzle-kit", ["check", "--config", config], {
      cwd: scratch,
      stdio: ["ignore", "inherit", "inherit"],
    });
    const output = execFileSync(
      "drizzle-kit",
      ["generate", "--config", config],
      {
        cwd: scratch,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "inherit"],
      },
    );
    // Generation can exit successfully even when it cannot compare schemas.
    if (!NO_SCHEMA_CHANGES.test(output)) {
      throw new Error(
        `${output}\nSchema check failed. Update the migration history with mise run //apps/web:db:generate.`,
      );
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

checkSchema();
