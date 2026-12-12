import { randomBytes } from "node:crypto";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import { describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { findUserByEmail } from "@/accounts/users-store.ts";
import { closeDb, openPool } from "@/db/client.ts";
import { scratchDatabase } from "../../../../scripts/db/database-names.ts";
import {
  dropDatabase,
  resetDatabase,
} from "../../../../scripts/db/local-databases.ts";
import {
  copyScratchTree,
  scratchDirectory,
} from "../../../support/scratch-directory.mts";
import { subprocesses } from "../../../support/subprocess-test-kit.mts";
import { requireTestCondition } from "../../../support/test-condition.ts";

const DATABASE_SUFFIX_BYTES = 6;

const MIGRATION_JOURNAL = z
  .object({
    entries: z.array(z.object({ tag: z.string() }).loose()),
  })
  .loose();

// Copies the migrations that come before the one tagged `before`.
async function copyLegacyMigrations(
  directory: string,
  before: string,
): Promise<void> {
  await copyScratchTree("drizzle", directory);
  const path = join(directory, "meta", "_journal.json");
  const journal = MIGRATION_JOURNAL.parse(
    JSON.parse(await readFile(path, "utf8")),
  );
  const first = journal.entries.findIndex(({ tag }) => tag === before);
  requireTestCondition(
    first > 0,
    `The ${before} migration must be in the journal`,
  );
  journal.entries.splice(first);
  await writeFile(path, JSON.stringify(journal));
}

async function seedOverlappingFights(
  pool: ReturnType<typeof openPool>,
): Promise<void> {
  await pool.query(`
    WITH owner AS (
      INSERT INTO users (email, name, health_since)
      VALUES ('overlap-owner@example.test', 'Owner', '2025-01-01') RETURNING id
    ), member AS (
      INSERT INTO users (email, name, health_since)
      VALUES ('overlap-member@example.test', 'Member', '2025-01-01') RETURNING id
    ), guest AS (
      INSERT INTO users (email, name, health_since)
      VALUES ('overlap-guest@example.test', 'Guest', '2025-01-01') RETURNING id
    ), shared AS (
      INSERT INTO quests (user_id, name)
      SELECT id, name FROM owner CROSS JOIN (VALUES ('Early'), ('Recent'), ('Empty')) q(name)
      RETURNING id, user_id, name
    ), members AS (
      INSERT INTO quest_members (quest_id, user_id, joined_at)
      SELECT shared.id, member.id, '2025-01-02'::timestamptz FROM shared, member WHERE name <> 'Empty'
      UNION ALL
      SELECT shared.id, guest.id, '2025-01-05'::timestamptz FROM shared, guest WHERE name = 'Early'
    )
    INSERT INTO fights (user_id, quest_id, started_by, monster, started_at)
    SELECT id, null::uuid, id, 'ink-imp', '2025-01-03'::timestamptz FROM owner
    UNION ALL
    SELECT null::uuid, id, user_id, 'candle-moth',
           CASE name WHEN 'Early' THEN '2025-01-04'::timestamptz ELSE '2025-01-06'::timestamptz END
    FROM shared
  `);
}

async function migrateRelease(
  databaseUrl: string,
  signal: AbortSignal,
): Promise<void> {
  await subprocesses().run(
    process.execPath,
    [
      "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
      "scripts/release/migrate.ts",
    ],
    {
      env: {
        DATABASE_URL: databaseUrl,
        NODE_ENV: "test",
        PRODUCTION_DATABASE_ISOLATED: "true",
      },
      signal,
    },
  );
}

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
      await migrateRelease(database.url, signal);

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

  test("retires performances and keeps their saved imprints", async ({
    signal,
  }) => {
    const directory = scratchDirectory("pre-rites-retirement-migrations");
    const suffix = randomBytes(DATABASE_SUFFIX_BYTES).toString("hex");
    const database = scratchDatabase(`upg_${suffix}`);
    const pool = openPool(database.url);
    try {
      await copyLegacyMigrations(directory, "0122_drop_rites_and_performances");
      await resetDatabase(database, directory);
      const { rows: before } = await pool.query(`
        WITH owner AS (
          INSERT INTO users (email, name, rites_enabled)
          VALUES ('rite-owner@example.test', 'Owner', true) RETURNING id
        ), rite AS (
          INSERT INTO rites (user_id, name, first_message, replies)
          SELECT id, 'Capture', 'What are you making?', '["Noted."]'::jsonb
          FROM owner RETURNING user_id
        ), quest AS (
          INSERT INTO quests (user_id, name)
          SELECT user_id, 'Pottery' FROM rite RETURNING id, user_id
        ), scroll AS (
          INSERT INTO lists (quest_id, name, type, position)
          SELECT id, 'Ideas', 'plain', 0 FROM quest RETURNING id, quest_id
        ), performance AS (
          INSERT INTO performances (quest_id, list_id, rite_snapshot, added)
          SELECT quest_id, id, '{"name":"Capture"}'::jsonb, 1 FROM scroll
          RETURNING id, quest_id, list_id
        ), message AS (
          INSERT INTO performance_messages
            (id, performance_id, user_id, author, text, reply, added, position)
          SELECT gen_random_uuid(), performance.id, quest.user_id, 'Owner',
                 'Mix the glaze', 'Noted.', 1, 0
          FROM performance JOIN quest ON quest.id = performance.quest_id
          RETURNING performance_id, text
        )
        INSERT INTO list_items (quest_id, list_id, position, text)
        SELECT quest_id, list_id, 0, message.text FROM performance
        JOIN message ON message.performance_id = performance.id
        RETURNING id, quest_id, list_id, text
      `);

      expect(before).toHaveLength(1);

      await migrateRelease(database.url, signal);

      const { rows: after } = await pool.query(
        "SELECT id, quest_id, list_id, text FROM list_items",
      );

      expect(after).toStrictEqual(before);

      const { rows: retired } = await pool.query(`
        SELECT
          to_regclass('rites') AS rites,
          to_regclass('performances') AS performances,
          to_regclass('performance_messages') AS messages,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'users'
              AND column_name = 'rites_enabled'
          ) AS enabled
      `);

      expect(retired).toStrictEqual([
        { rites: null, performances: null, messages: null, enabled: false },
      ]);
    } finally {
      try {
        await pool.end();
        await dropDatabase(database);
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    }
  });

  test("renames duplicate lists at release and protects their new names", async ({
    signal,
  }) => {
    const directory = scratchDirectory("pre-list-name-migrations");
    const suffix = randomBytes(DATABASE_SUFFIX_BYTES).toString("hex");
    const database = scratchDatabase(`upg_${suffix}`);
    const pool = openPool(database.url);
    try {
      await copyLegacyMigrations(directory, "0114_list_names_unique");
      await resetDatabase(database, directory);
      await pool.query(`
        WITH owner AS (
          INSERT INTO users (email, name)
          VALUES ('list-owner@example.test', 'Owner') RETURNING id
        ), made AS (
          INSERT INTO quests (user_id, name)
          SELECT id, quest FROM owner CROSS JOIN (VALUES ('Workshop'), ('Garden')) q(quest)
          RETURNING id, name
        )
        INSERT INTO lists (quest_id, position, name, type)
        SELECT id, position, list_name, 'plain'
        FROM made JOIN (VALUES
          ('Workshop', 0, 'Tasks'),
          ('Workshop', 1, U&'\\00A0Tasks\\0009'),
          ('Workshop', 2, 'Tasks'),
          ('Workshop', 3, 'tasks 2'),
          ('Garden', 0, 'Tasks')
        ) AS seed(quest, position, list_name) ON made.name = seed.quest
      `);

      await migrateRelease(database.url, signal);

      const { rows } = await pool.query(`
        SELECT q.name AS quest, l.name
        FROM lists l JOIN quests q ON q.id = l.quest_id
        JOIN users u ON u.id = q.user_id
        WHERE u.email = 'list-owner@example.test'
        ORDER BY q.name, l.position
      `);

      expect(rows).toStrictEqual([
        { quest: "Garden", name: "Tasks" },
        { quest: "Workshop", name: "Tasks" },
        { quest: "Workshop", name: "Tasks 3" },
        { quest: "Workshop", name: "Tasks 4" },
        { quest: "Workshop", name: "tasks 2" },
      ]);
      await expect(
        pool.query(`
        INSERT INTO lists (quest_id, position, name, type)
        SELECT q.id, 4, U&'\\0009tAsKs 3\\00A0', 'plain'
        FROM quests q JOIN users u ON u.id = q.user_id
        WHERE u.email = 'list-owner@example.test' AND q.name = 'Workshop'
      `),
      ).rejects.toMatchObject({ code: "23505" });
    } finally {
      try {
        await pool.end();
      } finally {
        await Promise.all([
          dropDatabase(database),
          rm(directory, { recursive: true }),
        ]);
      }
    }
  });

  test("releases active quest fighters without deleting their fight history", async ({
    signal,
  }) => {
    const directory = scratchDirectory("pre-fighters-migrations");
    const suffix = randomBytes(DATABASE_SUFFIX_BYTES).toString("hex");
    const database = scratchDatabase(`upg_${suffix}`);
    const pool = openPool(database.url);
    try {
      await copyLegacyMigrations(directory, "0106_fighters");
      await resetDatabase(database, directory);
      await seedOverlappingFights(pool);

      await migrateRelease(database.url, signal);

      expect(
        (
          await pool.query(`
    SELECT u.name, coalesce(q.name, 'Home') AS scope, p.reason,
           p.joined_at::date::text AS joined, f.closed_at IS NOT NULL AS closed
    FROM fighters p
    JOIN users u ON u.id = p.user_id
    JOIN fights f ON f.id = p.fight_id
    LEFT JOIN quests q ON q.id = f.quest_id
    ORDER BY u.name, scope
  `)
        ).rows,
      ).toStrictEqual([
        {
          name: "Guest",
          scope: "Early",
          reason: "release",
          joined: "2025-01-05",
          closed: false,
        },
        {
          name: "Member",
          scope: "Early",
          reason: "release",
          joined: "2025-01-04",
          closed: false,
        },
        {
          name: "Member",
          scope: "Recent",
          reason: "release",
          joined: "2025-01-06",
          closed: false,
        },
        {
          name: "Owner",
          scope: "Early",
          reason: "release",
          joined: "2025-01-04",
          closed: false,
        },
        {
          name: "Owner",
          scope: "Empty",
          reason: "release",
          joined: "2025-01-06",
          closed: true,
        },
        {
          name: "Owner",
          scope: "Home",
          reason: null,
          joined: "2025-01-03",
          closed: false,
        },
        {
          name: "Owner",
          scope: "Recent",
          reason: "release",
          joined: "2025-01-06",
          closed: false,
        },
      ]);

      const solo = await pool.query(`
        WITH home AS (
          INSERT INTO fights (user_id, started_by, monster, started_at)
          SELECT id, id, 'ink-imp', now() FROM users
          WHERE email = 'overlap-member@example.test'
          RETURNING id, user_id
        )
        INSERT INTO fighters (fight_id, user_id, joined_at)
        SELECT id, user_id, now() FROM home
        RETURNING fight_id
      `);

      expect(solo.rows).toHaveLength(1);
    } finally {
      try {
        await pool.end();
      } finally {
        await Promise.all([
          dropDatabase(database),
          rm(directory, { recursive: true, force: true }),
        ]);
      }
    }
  });

  test("moves stored fights to the new roster at release", async ({
    signal,
  }) => {
    const directory = scratchDirectory("pre-roster-migrations");
    const suffix = randomBytes(DATABASE_SUFFIX_BYTES).toString("hex");
    const database = scratchDatabase(`upg_${suffix}`);
    const pool = openPool(database.url);
    try {
      await copyLegacyMigrations(directory, "0109_monster_roster");
      await resetDatabase(database, directory);
      await pool.query(`
    WITH owner AS (
      INSERT INTO users (email, name, health_since)
      VALUES ('roster-owner@example.test', 'Owner', '2025-01-01') RETURNING id
    )
    INSERT INTO fights (user_id, started_by, monster, started_at, closed_at, settled)
    SELECT id, id, old.monster, '2025-01-02'::timestamptz,
           CASE WHEN old.monster <> 'ink-imp' THEN '2025-01-03'::timestamptz END,
           jsonb_build_object('participants', jsonb_build_object(id::text, jsonb_build_object(
             'joinedAt', '2025-01-02T00:00:00Z', 'endedAt', '2025-01-02T12:00:00Z', 'outcome', 'slaying'
           )))
    FROM owner CROSS JOIN (VALUES
      ('ink-imp'), ('candle-moth'), ('dust-wraith'), ('margin-gremlin'),
      ('hollow-clerk'), ('ledger-wyrm'), ('snooze-hydra'), ('the-unfinished')
    ) old(monster)
  `);

      await migrateRelease(database.url, signal);

      const { rows } = await pool.query<{
        readonly monster: string;
        readonly deadline: Date | null;
      }>("SELECT monster, deadline FROM fights ORDER BY monster");

      const participation = await pool.query(`
        SELECT f.monster, p.reason
        FROM fighters p JOIN fights f ON f.id = p.fight_id
        WHERE f.monster = 'snooze-imp' AND f.closed_at IS NOT NULL
      `);

      expect(participation.rows).toStrictEqual([
        { monster: "snooze-imp", reason: "closed" },
      ]);

      expect(rows.map(({ monster }) => monster)).toStrictEqual([
        "backlog-wyvern",
        "blank-book",
        "burnout-wisp",
        "busywork-hydra",
        "clutter-gnome",
        "lapse-crawler",
        "snooze-imp",
        "someday-spectre",
      ]);
      expect(
        rows
          .filter(({ deadline }) => deadline !== null)
          .map(({ monster }) => monster),
      ).toStrictEqual(["backlog-wyvern", "burnout-wisp", "someday-spectre"]);
    } finally {
      try {
        await pool.end();
      } finally {
        await Promise.all([
          dropDatabase(database),
          rm(directory, { recursive: true, force: true }),
        ]);
      }
    }
  });
});
