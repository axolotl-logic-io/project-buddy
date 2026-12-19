// For the tests of one migration's scenarios: each seeds a database of its
// own at the migrations before the one under test, as the site left it,
// then applies the rest as a release does.
import { copyFile, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { openPool } from "@/server/infrastructure/db/client.ts";
import { scratchDatabase } from "../../../scripts/db/database-names.ts";
import {
  dropDatabase,
  resetDatabase,
} from "../../../scripts/db/local-databases.ts";
import {
  applyMigrations,
  MIGRATIONS_FOLDER,
} from "../../../scripts/db/migrations.ts";
import {
  ensureScratchDirectory,
  scratchDirectory,
} from "../../support/scratch-directory.mts";

// The site's migration journal, as far as these tests read it.
const JOURNAL = z.looseObject({
  entries: z.array(z.looseObject({ tag: z.string() })),
});

interface OldDatabase {
  readonly query: (sql: string) => Promise<unknown[]>;
}

// Writes into folder the site's migrations before migration.
async function migrationsBefore(
  migration: string,
  folder: string,
): Promise<void> {
  const journal = JOURNAL.parse(
    JSON.parse(
      await readFile(join(MIGRATIONS_FOLDER, "meta", "_journal.json"), "utf8"),
    ),
  );
  const index = journal.entries.findIndex(({ tag }) => tag === migration);
  if (index < 0) {
    throw new Error(`The journal has no ${migration}`);
  }
  const entries = journal.entries.slice(0, index);
  ensureScratchDirectory(join(folder, "meta"));
  await Promise.all(
    entries.map(({ tag }) =>
      copyFile(
        join(MIGRATIONS_FOLDER, `${tag}.sql`),
        join(folder, `${tag}.sql`),
      ),
    ),
  );
  await writeFile(
    join(folder, "meta", "_journal.json"),
    JSON.stringify({ ...journal, entries }),
  );
}

// Seeds a database of the test's own, named for scratch, at the
// migrations before migration, migrates it, and checks it. Dropped when
// the test ends. A file's tests run one at a time, so they can share the
// one scratch name.
async function migrated(
  {
    migration,
    scratch,
  }: { readonly migration: string; readonly scratch: string },
  seed: (database: OldDatabase) => Promise<void>,
  check: (database: OldDatabase) => Promise<void>,
): Promise<void> {
  const database = scratchDatabase(scratch);
  const folder = scratchDirectory(`pb-${scratch.replaceAll("_", "-")}`);
  const pool = openPool(database.url);
  const old: OldDatabase = {
    query: async (sql: string): Promise<unknown[]> =>
      (await pool.query<Record<string, unknown>>(sql)).rows,
  };
  try {
    await migrationsBefore(migration, folder);
    await resetDatabase(database, folder);
    await seed(old);
    await applyMigrations(database.url);
    await check(old);
  } finally {
    try {
      await pool.end();
    } finally {
      await Promise.all([
        dropDatabase(database),
        rm(folder, { recursive: true }),
      ]);
    }
  }
}

export type { OldDatabase };
export { migrated };
