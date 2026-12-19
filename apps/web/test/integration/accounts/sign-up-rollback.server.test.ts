import { drizzle } from "drizzle-orm/node-postgres";
import { describe, expect, test, vi } from "vitest";
import { hashToken, newToken } from "@/server/auth/emailed-link.ts";
import { openPool } from "@/server/infrastructure/db/client.ts";
import { scratchDatabase } from "../../../scripts/db/database-names.ts";
import {
  dropDatabase,
  resetDatabase,
} from "../../../scripts/db/local-databases.ts";

import { testDatabaseTime } from "../../support/test-database/clock-test-kit.ts";

const MABEL = { name: "Mabel", timeZone: "UTC" };

const LINK_LIFETIME_MS = 60_000;

describe("sign up rollback", () => {
  test("a failed account insert rolls back sign-up consumption and permits exactly one retry", async () => {
    const database = scratchDatabase("signup_rollback");
    const pool = openPool(database.url);
    try {
      await resetDatabase(database);
      const email = "rollback@example.test";
      const token = newToken();
      const tokenHash = await hashToken(token);
      const now = await testDatabaseTime(0, drizzle(pool));
      await pool.query(
        "insert into signup_links (email, token_hash, expires_at) values ($1, $2, $3)",
        [email, tokenHash, new Date(now.getTime() + LINK_LIFETIME_MS)],
      );
      // This database is this test's alone. Fail the insert after the claim
      // has executed, not the connection or the sign-up read beforehand.
      await pool.query(`
      create function reject_account_insert() returns trigger language plpgsql
      as $$ begin raise exception 'simulated account storage failure'; end $$
    `);
      await pool.query(`
      create trigger reject_account before insert on users
      for each row execute function reject_account_insert()
    `);
      vi.stubEnv("DATABASE_URL", database.url);
      vi.resetModules();
      const { confirmSignUp } = await import(
        "@/server/writes/accounts/sign-up-links.ts"
      );
      const { readSignUpEmail } = await import(
        "@/server/reads/accounts/sign-up-link-reads.ts"
      );

      await expect(confirmSignUp(token, now, MABEL)).rejects.toMatchObject({
        errorCase: "database-query-failed",
        cause: { cause: { message: "simulated account storage failure" } },
      });
      await expect(readSignUpEmail(token, now)).resolves.toBe(email);
      expect(
        (await pool.query("select id from users where email = $1", [email]))
          .rows,
      ).toStrictEqual([]);

      await pool.query("drop trigger reject_account on users");
      const grant = await confirmSignUp(token, now, MABEL);

      expect(grant).toBeDefined();
      expect(
        (
          await pool.query("select id, role from users where email = $1", [
            email,
          ])
        ).rows,
      ).toStrictEqual([{ id: grant?.id, role: "user" }]);
      await expect(readSignUpEmail(token, now)).resolves.toBeUndefined();
      await expect(confirmSignUp(token, now, MABEL)).resolves.toBeUndefined();
    } finally {
      const { closeDb } = await import("@/server/infrastructure/db/client.ts");
      await closeDb();
      vi.unstubAllEnvs();
      vi.resetModules();
      await pool.end();
      await dropDatabase(database);
    }
  });
});
