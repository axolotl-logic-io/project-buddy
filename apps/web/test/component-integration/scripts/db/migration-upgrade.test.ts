import { randomBytes } from "node:crypto";
import process from "node:process";
import { describe, expect, test, vi } from "vitest";
import { findUserByEmail } from "@/accounts/users-store.ts";
import { closeDb, openPool } from "@/db/client.ts";
import { scratchDatabase } from "../../../../scripts/db/database-names.ts";
import {
  dropDatabase,
  resetDatabase,
} from "../../../../scripts/db/local-databases.ts";
import { subprocesses } from "../../../support/subprocess-test-kit.mts";
import { requireTestCondition } from "../../../support/test-condition.ts";

const DATABASE_SUFFIX_BYTES = 6;

describe("database migration upgrade", () => {
  test("upgrades existing accounts, quests and tasks during Release", async ({
    signal,
  }) => {
    const { MIGRATION_BASE_FOLDER } = process.env;
    requireTestCondition(
      MIGRATION_BASE_FOLDER !== undefined && MIGRATION_BASE_FOLDER !== "",
      "Run the migration upgrade task with MIGRATION_BASE set.",
    );
    const suffix = randomBytes(DATABASE_SUFFIX_BYTES).toString("hex");
    const database = scratchDatabase(`upg_${suffix}`);
    const pool = openPool(database.url);
    const email = "quest-owner@example.test";
    try {
      await resetDatabase(database, MIGRATION_BASE_FOLDER);

      // Use the base schema to seed records the previous site could save.
      const { rows } = await pool.query(
        `WITH account AS (
        INSERT INTO users (email, name, time_zone, created_at, health_since)
        VALUES ($1, 'Quest Owner', 'America/New_York', $2, $2) RETURNING id
      ), life AS (
        INSERT INTO quests (user_id, name, life, created_at)
        SELECT id, 'Life', true, $2 FROM account
      ), quest AS (
        INSERT INTO quests (user_id, name, next_task_number, created_at)
        SELECT id, 'Learn pottery', 3, $2 FROM account RETURNING id
      ), task_list AS (
        INSERT INTO lists (quest_id, position, name, type)
        SELECT id, 0, 'Practice', 'task' FROM quest RETURNING id, quest_id
      )
      INSERT INTO list_items
        (quest_id, list_id, position, text, task_number, checked_off, checked_off_on, recurring, cadence, created_at)
      SELECT quest_id, id, 0, 'Center clay', 1, false, null, false, 'daily', $2 FROM task_list
      UNION ALL
      SELECT quest_id, id, 1, 'Trim a bowl', 2, true, date '2025-01-12', true, 'weekly', $2 FROM task_list
      RETURNING id`,
        [email, "2025-01-01T00:00:00Z"],
      );

      expect(rows).toHaveLength(2);

      const {
        rows: [base],
      } = await pool.query<{
        readonly began: Date;
        readonly needsHealthReset: boolean;
      }>(
        "SELECT to_regclass('home_fights') IS NULL AND to_regclass('fights') IS NULL AS \"needsHealthReset\", now() AS began",
      );
      await subprocesses().run(
        process.execPath,
        [
          "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
          "scripts/release/migrate.ts",
        ],
        {
          env: {
            DATABASE_URL: database.url,
            NODE_ENV: "test",
            PRODUCTION_DATABASE_ISOLATED: "true",
          },
          signal,
        },
      );

      vi.stubEnv("DATABASE_URL", database.url);
      const account = await findUserByEmail(email);

      expect(account).toMatchObject({
        email,
        name: "Quest Owner",
        timeZone: "America/New_York",
        accountState: "signed_up",
      });
      expect(
        (
          await pool.query(
            `SELECT CASE WHEN $3 THEN health_since BETWEEN $2 AND now()
                     ELSE health_since = $4 END AS expected
         FROM users WHERE email = $1`,
            [
              email,
              base?.began,
              base?.needsHealthReset,
              "2025-01-01T00:00:00Z",
            ],
          )
        ).rows,
      ).toStrictEqual([{ expected: true }]);
      expect(
        (
          await pool.query(
            "SELECT name, life FROM quests WHERE user_id = $1 ORDER BY life DESC",
            [account?.id],
          )
        ).rows,
      ).toStrictEqual([
        { name: "Life", life: true },
        { name: "Learn pottery", life: false },
      ]);
      expect(
        (
          await pool.query(
            `SELECT q.name AS quest, l.name AS list, i.text, i.task_number AS "taskNumber",
                i.checked_off AS "checkedOff", i.checked_off_on::text AS "checkedOffOn",
                i.recurring, i.cadence
         FROM list_items i
         JOIN lists l ON l.id = i.list_id
         JOIN quests q ON q.id = i.quest_id AND q.id = l.quest_id
         WHERE q.user_id = $1
         ORDER BY i.position`,
            [account?.id],
          )
        ).rows,
      ).toStrictEqual([
        {
          quest: "Learn pottery",
          list: "Practice",
          text: "Center clay",
          taskNumber: 1,
          checkedOff: false,
          checkedOffOn: null,
          recurring: false,
          cadence: "daily",
        },
        {
          quest: "Learn pottery",
          list: "Practice",
          text: "Trim a bowl",
          taskNumber: 2,
          checkedOff: true,
          checkedOffOn: "2025-01-12",
          recurring: true,
          cadence: "weekly",
        },
      ]);
    } finally {
      vi.unstubAllEnvs();
      try {
        await Promise.all([pool.end(), closeDb()]);
      } finally {
        await dropDatabase(database);
      }
    }
  });
});
