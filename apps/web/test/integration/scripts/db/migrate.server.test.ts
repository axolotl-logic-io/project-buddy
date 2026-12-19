import { describe, expect, test } from "vitest";
import { openPool } from "@/server/infrastructure/db/client.ts";
import { scratchDatabase } from "../../../../scripts/db/database-names.ts";
import {
  dropDatabase,
  resetDatabase,
} from "../../../../scripts/db/local-databases.ts";
import { prepareDatabase } from "../../../../scripts/db/migrate.ts";
import { migrationState } from "../../../../scripts/db/migrations.ts";

describe("database migrate", () => {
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

      await expect(migrationState(database.url)).resolves.toBe("diverged");
      await expect(prepareDatabase(database)).resolves.toBe(true);
      await expect(migrationState(database.url)).resolves.toBe("current");
    } finally {
      await dropDatabase(database);
    }
  });
});
