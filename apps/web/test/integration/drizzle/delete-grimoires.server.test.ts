import { describe, expect, test } from "vitest";
import { migrated } from "./migration-test-kit.ts";

describe("quest deletion migration", () => {
  test("keeps active quests and soft deletes formerly completed and abandoned quests", async () => {
    expect.hasAssertions();

    await migrated(
      { migration: "0125_delete_quests", scratch: "deleted_quests" },
      async (database) => {
        await database.query(`
        WITH owner AS (
          INSERT INTO users (email, name)
          VALUES ('quest-deletion@example.test', 'Owner') RETURNING id
        ), made AS (
          INSERT INTO quests (user_id, name, life, status)
          SELECT id, name, life, status
          FROM owner CROSS JOIN (VALUES
            ('Life', true, 'active'),
            ('Garden', false, 'active'),
            ('Pottery', false, 'completed'),
            ('Woodwork', false, 'abandoned')
          ) AS seed(name, life, status)
          RETURNING id, user_id, status
        )
        INSERT INTO events (user_id, event, quest_id, source)
        SELECT user_id, 'completing-quests', id, id
        FROM made WHERE status = 'completed'
      `);
      },
      async (database) => {
        await expect(
          database.query(`
          SELECT q.name, q.status, q.life, e.event
          FROM quests q
          JOIN users u ON u.id = q.user_id
          LEFT JOIN events e ON e.quest_id = q.id
          WHERE u.email = 'quest-deletion@example.test'
          ORDER BY q.name
        `),
        ).resolves.toStrictEqual([
          { name: "Garden", status: "active", life: false, event: null },
          { name: "Life", status: "active", life: true, event: null },
          {
            name: "Pottery",
            status: "deleted",
            life: false,
            event: null,
          },
          { name: "Woodwork", status: "deleted", life: false, event: null },
        ]);
      },
    );
  });
});
