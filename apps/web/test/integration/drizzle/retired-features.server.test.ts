import { describe, expect, test } from "vitest";
import { migrated } from "./migration-test-kit.ts";

describe("retired feature migration", () => {
  test("removes retired records and keeps current fights, spells, and Undo", async () => {
    expect.hasAssertions();

    await migrated(
      {
        migration: "0128_retire_grimoire_fights_and_imprints",
        scratch: "retired_features",
      },
      async (database) => {
        await database.query(`
          WITH owner AS (
            INSERT INTO users (email, name)
            VALUES ('retired-features@example.test', 'Owner') RETURNING id
          ), grimoire AS (
            INSERT INTO quests (user_id, name)
            SELECT id, 'Garden' FROM owner RETURNING id, user_id
          ), passage AS (
            INSERT INTO lists (quest_id, name, type, position)
            SELECT id, 'Ideas', 'plain', 0 FROM grimoire RETURNING id, quest_id
          ), spell AS (
            INSERT INTO list_items (quest_id, list_id, position, text)
            SELECT quest_id, id, 0, 'Plant a tree' FROM passage RETURNING id
          ), notes AS (
            INSERT INTO list_item_notes (list_item_id, text)
            SELECT id, 'Retired note' FROM spell
          ), revisions AS (
            INSERT INTO list_changes (list_id, version, inverse)
            SELECT id, 1, '{"kind":"remove","notes":[{"text":"Retired note"}]}'::jsonb
            FROM passage
          ), activity AS (
            INSERT INTO events (user_id, quest_id, event, source)
            SELECT user_id, id, kind, id
            FROM grimoire CROSS JOIN (VALUES ('adding'), ('completing-quests')) e(kind)
          ), fight AS (
            INSERT INTO fights (user_id, quest_id, monster, started_at, closed_at, deadline)
            SELECT user_id, NULL, 'skeleton', now(), NULL, NULL::timestamptz FROM grimoire
            UNION ALL
            SELECT NULL, id, 'ghoul', now(), now(), NULL FROM grimoire
            UNION ALL
            SELECT user_id, NULL, 'snooze-imp', now(), now(), NULL FROM grimoire
            UNION ALL
            SELECT user_id, NULL, 'skeleton', now(), now(), now() FROM grimoire
            RETURNING id, started_at, closed_at
          )
          INSERT INTO fighters (fight_id, user_id, joined_at, left_at, reason)
          SELECT fight.id, owner.id, started_at, closed_at,
                 CASE WHEN closed_at IS NOT NULL THEN 'closed' END
          FROM fight CROSS JOIN owner
        `);
      },
      async (database) => {
        await expect(
          database.query(`
          SELECT
            (SELECT array_agg(monster ORDER BY monster) FROM fights) AS monsters,
            (SELECT count(*)::integer FROM fighters) AS fighters,
            (SELECT array_agg(event ORDER BY event) FROM events) AS events,
            (SELECT text FROM list_items) AS spell,
            (SELECT inverse FROM list_changes) AS inverse,
            (SELECT count(*)::integer FROM list_item_notes) AS notes
        `),
        ).resolves.toStrictEqual([
          {
            monsters: ["skeleton"],
            fighters: 1,
            events: ["adding"],
            spell: "Plant a tree",
            inverse: { kind: "remove" },
            notes: 0,
          },
        ]);
      },
    );
  });
});
