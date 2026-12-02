import { expect, test } from "vitest";
import { openPool } from "@/db/client.ts";
import { scratchDatabase } from "../../../../scripts/db/database-names.ts";
import {
  dropDatabase,
  resetDatabase,
} from "../../../../scripts/db/local-databases.ts";
import { prepareDatabase } from "../../../../scripts/db/migrate.ts";
import { migrationState } from "../../../../scripts/db/migrations.ts";

test("preparing a database resets a migration applied at its old journal timestamp", async () => {
  const database = scratchDatabase("renumbered");
  try {
    await resetDatabase(database);
    const pool = openPool(database.url);
    try {
      // Keep the last migration's SQL and hash as they were before renumbering.
      const { rowCount } = await pool.query(`
        UPDATE drizzle.__drizzle_migrations SET created_at = created_at - 1
        WHERE created_at = (SELECT max(created_at) FROM drizzle.__drizzle_migrations)
      `);
      expect(rowCount).toBe(1);
    } finally {
      await pool.end();
    }

    expect(await migrationState(database.url)).toBe("diverged");
    expect(await prepareDatabase(database)).toBe(true);
    expect(await migrationState(database.url)).toBe("current");
  } finally {
    await dropDatabase(database);
  }
});
