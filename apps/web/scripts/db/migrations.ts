import { fileURLToPath } from "node:url";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { z } from "zod";

const MIGRATIONS_FOLDER = fileURLToPath(
  new URL("../../drizzle", import.meta.url),
);
const DATABASE_TIMEOUT_MS = 3000;
const UNDEFINED_TABLE = "42P01";

const APPLIED_MIGRATIONS = z.array(
  z.object({ hash: z.string(), timestamp: z.string().nullable() }),
);

type MigrationState = "current" | "pending" | "diverged";

async function appliedMigrations(
  databaseUrl: string,
): Promise<z.infer<typeof APPLIED_MIGRATIONS>> {
  const client = new pg.Client({
    connectionString: databaseUrl,
    connectionTimeoutMillis: DATABASE_TIMEOUT_MS,
  });
  try {
    await client.connect();
    await client.query(
      `SET statement_timeout = ${DATABASE_TIMEOUT_MS.toString(10)}`,
    );
    const { rows } = await client.query(
      "SELECT hash, created_at::text AS timestamp FROM drizzle.__drizzle_migrations ORDER BY created_at, id",
    );
    return APPLIED_MIGRATIONS.parse(rows);
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === UNDEFINED_TABLE
    ) {
      return [];
    }
    throw error;
  } finally {
    await client.end();
  }
}

// A database is ready only when its journal matches the candidate's. Drizzle
// uses the latest timestamp to decide what to apply, so a gap or a changed
// timestamp in the applied history cannot be repaired by running migrate.
async function migrationState(
  databaseUrl: string,
  migrationsFolder = MIGRATIONS_FOLDER,
): Promise<MigrationState> {
  const expected = readMigrationFiles({ migrationsFolder });
  if (expected.length === 0) {
    throw new Error("The release migration journal is empty.");
  }
  let previous = 0;
  for (const { folderMillis } of expected) {
    if (!Number.isSafeInteger(folderMillis) || folderMillis <= previous) {
      throw new Error("The migration journal timestamps must increase.");
    }
    previous = folderMillis;
  }

  const applied = await appliedMigrations(databaseUrl);
  for (const [index, { hash, timestamp }] of applied.entries()) {
    const entry = expected[index];
    if (entry?.hash !== hash || String(entry.folderMillis) !== timestamp) {
      return "diverged";
    }
  }
  if (applied.length < expected.length) {
    return "pending";
  }
  return "current";
}

async function applyMigrations(
  databaseUrl: string,
  migrationsFolder = MIGRATIONS_FOLDER,
): Promise<void> {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    connectionTimeoutMillis: DATABASE_TIMEOUT_MS,
    max: 1,
  });
  try {
    await migrate(drizzle({ client: pool }), { migrationsFolder });
  } finally {
    await pool.end();
  }
}

export {
  appliedMigrations,
  applyMigrations,
  MIGRATIONS_FOLDER,
  migrationState,
};
