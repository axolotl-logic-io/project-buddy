// `mise run //apps/web:db:migrate`: makes this branch's development database
// if it's missing, and gives it this checkout's migrations. Drizzle's
// migrator applies only migrations newer than the last one applied, so it
// can't repair a history that differs from the checkout, such as one with a
// migration renumbered or edited after a rebase. Then the database is
// dropped and migrated afresh. Its data is lost; that is the price of a
// database that matches the code. `dev` and `sign-in-link` run this first;
// `mise run doctor` reads migrationState.
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import { type LocalDatabase, localDatabase } from "./database-names.ts";
import {
  databaseExists,
  migrateDatabase,
  resetDatabase,
  WrongServerError,
} from "./local-databases.ts";
import { appliedMigrations, MIGRATIONS_FOLDER } from "./migrations.ts";

type MigrationState = "current" | "pending" | "diverged";

// Whether the database has exactly the checkout's migrations, lacks some,
// or has some the checkout doesn't. It changes nothing.
async function migrationState(
  database: LocalDatabase,
): Promise<MigrationState> {
  const applied = new Set(
    (await appliedMigrations(database.url)).map(({ hash }) => hash),
  );
  const files = (await readdir(MIGRATIONS_FOLDER)).filter((file) =>
    file.endsWith(".sql"),
  );
  const known = new Set(
    await Promise.all(
      files.map(async (file) =>
        createHash("sha256")
          .update(await readFile(join(MIGRATIONS_FOLDER, file)))
          .digest("hex"),
      ),
    ),
  );
  if ([...applied].some((hash) => !known.has(hash))) {
    return "diverged";
  }
  if ([...known].some((hash) => !applied.has(hash))) {
    return "pending";
  }
  return "current";
}

// Brings the database to the checkout's migrations, and says whether that
// took a reset.
async function prepareDatabase(database: LocalDatabase): Promise<boolean> {
  if (!(await databaseExists(database))) {
    await resetDatabase(database);
    return false;
  }
  if ((await migrationState(database)) === "diverged") {
    await resetDatabase(database);
    return true;
  }
  await migrateDatabase(database);
  // Migrations older than the last one applied are skipped, not applied.
  if ((await migrationState(database)) !== "current") {
    await resetDatabase(database);
    return true;
  }
  return false;
}

if (import.meta.main) {
  try {
    const database = localDatabase("dev");
    if (await prepareDatabase(database)) {
      console.log(
        `Reset ${database.name}: its migrations differed from this checkout's, so its data is gone.`,
      );
    } else {
      console.log(`${database.name} has this checkout's migrations.`);
    }
  } catch (error) {
    if (error instanceof WrongServerError) {
      console.error(error.message);
    } else {
      // The error may hold connection details, so it isn't printed.
      console.error(
        "The development database is unavailable or its migrations failed: run mise run doctor, and check Docker.",
      );
    }
    process.exitCode = 1;
  }
}

export { migrationState };
