// drizzle/0116_pinned_lists.sql, on a database as the site left it: each
// quest's first three lists, in the order its Overview showed them with
// essays after the other lists, become its pinned lists, in that order,
// so no Overview opens empty. Its other lists start unpinned.
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { migrated } from "./migration-test-kit.ts";

// The migration under test, and the scratch database its test seeds.
const PINNED_PASSAGES = {
  migration: "0116_pinned_lists",
  scratch: "pinned_lists",
} as const;
const PINNED_PASSAGE = z.object({
  quest: z.string(),
  name: z.string(),
  pinned: z.number().nullable(),
});

describe("pinned lists", () => {
  test("pins each quest's first three lists, essays last, and no others", async () => {
    expect.hasAssertions();

    await migrated(
      PINNED_PASSAGES,
      async (database) => {
        await database.query(
          `WITH account AS (
            INSERT INTO users (email, name, time_zone)
            VALUES ('rosa@example.test', 'Rosa', 'UTC') RETURNING id
          ), quest AS (
            INSERT INTO quests (user_id, name)
            SELECT id, 'Thesis' FROM account
            UNION ALL SELECT id, 'Garden' FROM account
            RETURNING id, name
          )
          INSERT INTO lists (quest_id, position, name, type)
          SELECT id, 0, 'Draft', 'essay' FROM quest WHERE name = 'Thesis'
          UNION ALL SELECT id, 1, 'Tasks', 'task' FROM quest WHERE name = 'Thesis'
          UNION ALL SELECT id, 2, 'Quotes', 'plain' FROM quest WHERE name = 'Thesis'
          UNION ALL SELECT id, 3, 'Deadlines', 'date' FROM quest WHERE name = 'Thesis'
          UNION ALL SELECT id, 4, 'Field notes', 'quick-note' FROM quest WHERE name = 'Thesis'
          UNION ALL SELECT id, 0, 'Tasks', 'task' FROM quest WHERE name = 'Garden'`,
        );
      },
      async (database) => {
        const rows = z.array(PINNED_PASSAGE).parse(
          await database.query(
            `SELECT q.name AS quest, l.name, l.pinned_position AS pinned
             FROM lists l
             JOIN quests q ON q.id = l.quest_id
             JOIN users u ON u.id = q.user_id
             WHERE u.email = 'rosa@example.test'
             ORDER BY q.name, l.position`,
          ),
        );

        expect(rows).toStrictEqual([
          { quest: "Garden", name: "Tasks", pinned: 0 },
          { quest: "Thesis", name: "Draft", pinned: null },
          { quest: "Thesis", name: "Tasks", pinned: 0 },
          { quest: "Thesis", name: "Quotes", pinned: 1 },
          { quest: "Thesis", name: "Deadlines", pinned: 2 },
          { quest: "Thesis", name: "Field notes", pinned: null },
        ]);
      },
    );
  });
});
