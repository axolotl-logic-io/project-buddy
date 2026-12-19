import { describe, expect, test } from "vitest";
import { migrated } from "./migration-test-kit.ts";

describe("0127_library_pins", () => {
  test("backfills a personal pin for each existing Life", async () => {
    expect.hasAssertions();

    await migrated(
      { migration: "0127_library_pins", scratch: "library_pins" },
      async (database) => {
        await database.query(`
          WITH accounts AS (
            INSERT INTO users (email, name, time_zone)
            VALUES ('ada@example.test', 'Ada', 'UTC'),
                   ('mabel@example.test', 'Mabel', 'UTC'),
                   ('jo@example.test', 'Jo', 'UTC')
            RETURNING id, name
          ), made AS (
            INSERT INTO quests (user_id, name, life)
            SELECT id, 'Life', true FROM accounts WHERE name <> 'Jo'
            UNION ALL
            SELECT id, 'Garden', false FROM accounts
            RETURNING id, user_id, life
          )
          INSERT INTO quest_members (quest_id, user_id)
          SELECT made.id, accounts.id FROM made CROSS JOIN accounts
          WHERE made.life AND accounts.name = 'Jo'
        `);
      },
      async (database) => {
        await expect(
          database.query(`
          SELECT u.name, p.position, p.row, p.shown_list_ids AS "shownPassageIds", q.life,
                 q.user_id = u.id AS owned
          FROM library_pins p JOIN users u ON p.user_id = u.id
          JOIN quests q ON p.quest_id = q.id
          WHERE u.email IN ('ada@example.test', 'mabel@example.test', 'jo@example.test')
          ORDER BY u.name
        `),
        ).resolves.toStrictEqual([
          {
            name: "Ada",
            position: 0,
            row: null,
            shownPassageIds: null,
            life: true,
            owned: true,
          },
          {
            name: "Mabel",
            position: 0,
            row: null,
            shownPassageIds: null,
            life: true,
            owned: true,
          },
        ]);

        // The previous build can still insert Life after the migration runs.
        await database.query(`
          INSERT INTO quests (user_id, name, life)
          SELECT id, 'Life', true FROM users WHERE email = 'jo@example.test'
        `);

        await expect(
          database.query(`
          SELECT q.name, p.position FROM library_pins p
          JOIN users u ON p.user_id = u.id JOIN quests q ON p.quest_id = q.id
          WHERE u.email = 'jo@example.test'
        `),
        ).resolves.toStrictEqual([{ name: "Life", position: 0 }]);

        await database.query(`
          DELETE FROM quests USING users
          WHERE quests.user_id = users.id AND quests.life AND users.email = 'ada@example.test';
          DELETE FROM users WHERE email IN ('mabel@example.test', 'jo@example.test');
        `);

        await expect(
          database.query(`
          SELECT p.user_id FROM library_pins p
          LEFT JOIN users u ON p.user_id = u.id
          LEFT JOIN quests q ON p.quest_id = q.id
          WHERE u.email IN ('ada@example.test', 'mabel@example.test', 'jo@example.test')
            OR u.id IS NULL OR q.id IS NULL
        `),
        ).resolves.toStrictEqual([]);
      },
    );
  });
});
