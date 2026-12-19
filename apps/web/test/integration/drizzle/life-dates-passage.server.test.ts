// Issue #1326's migration scenarios, one test each: drizzle/
// 0103_life_dates_list.sql gives every Life that has no Dates list an
// empty one named Dates, after its other lists, and changes nothing else.
// Each test seeds a database of its own at the migrations before it, as the
// site left it, then applies the rest as a release does.
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { migrated, type OldDatabase } from "./migration-test-kit.ts";

// The migration under test, and the scratch database its tests seed.
const LIFE_DATES = {
  migration: "0103_life_dates_list",
  scratch: "life_dates",
} as const;
const LIFE_PASSAGE = z.object({
  email: z.string(),
  name: z.string(),
  type: z.string(),
  items: z.number(),
});
type LifePassage = z.infer<typeof LIFE_PASSAGE>;

// The lists of each Life the test seeded, by its owner's email and in
// order, with how many list items each has. Earlier migrations seed an
// account of their own, which this leaves out.
async function lifePassages(database: OldDatabase): Promise<LifePassage[]> {
  const rows = await database.query(
    `SELECT u.email, l.name, l.type, count(i.id)::int AS items
     FROM quests q
     JOIN users u ON u.id = q.user_id
     JOIN lists l ON l.quest_id = q.id
     LEFT JOIN list_items i ON i.list_id = l.id
     WHERE q.life AND u.email LIKE '%@example.test'
     GROUP BY u.email, l.id
     ORDER BY u.email, l.position`,
  );
  return z.array(LIFE_PASSAGE).parse(rows);
}

describe("life dates list", () => {
  test("an existing Life gains a Dates list", async () => {
    expect.hasAssertions();

    await migrated(
      LIFE_DATES,
      async (database) => {
        await database.query(
          `WITH account AS (
          INSERT INTO users (email, name, time_zone)
          VALUES ('mabel@example.test', 'Mabel', 'UTC') RETURNING id
        ), life AS (
          INSERT INTO quests (user_id, name, life)
          SELECT id, 'Life', true FROM account RETURNING id
        ), made AS (
          INSERT INTO lists (quest_id, position, name, type)
          SELECT id, 0, 'Tasks', 'task' FROM life
          UNION ALL SELECT id, 1, 'Ideas', 'plain' FROM life
          UNION ALL SELECT id, 2, 'Groceries', 'plain' FROM life
          RETURNING id, quest_id, name
        )
        INSERT INTO list_items (quest_id, list_id, position, text, task_number)
        SELECT quest_id, id, 0, 'Call the bank', 1 FROM made WHERE name = 'Tasks'
        UNION ALL
        SELECT quest_id, id, 0, 'Oat milk', null FROM made WHERE name = 'Groceries'`,
        );
        // A Life with no lists at all gets Dates as its first.
        await database.query(
          `WITH account AS (
          INSERT INTO users (email, name, time_zone)
          VALUES ('ada@example.test', 'Ada', 'UTC') RETURNING id
        )
        INSERT INTO quests (user_id, name, life)
        SELECT id, 'Life', true FROM account`,
        );
      },
      async (database) => {
        await expect(lifePassages(database)).resolves.toStrictEqual([
          { email: "ada@example.test", name: "Dates", type: "date", items: 0 },
          {
            email: "mabel@example.test",
            name: "Tasks",
            type: "task",
            items: 1,
          },
          {
            email: "mabel@example.test",
            name: "Ideas",
            type: "plain",
            items: 0,
          },
          {
            email: "mabel@example.test",
            name: "Groceries",
            type: "plain",
            items: 1,
          },
          {
            email: "mabel@example.test",
            name: "Dates",
            type: "date",
            items: 0,
          },
        ]);
      },
    );
  });

  test("a Life that has a Dates list is left alone", async () => {
    expect.hasAssertions();

    await migrated(
      LIFE_DATES,
      async (database) => {
        await database.query(
          `WITH account AS (
          INSERT INTO users (email, name, time_zone)
          VALUES ('mabel@example.test', 'Mabel', 'UTC') RETURNING id
        ), life AS (
          INSERT INTO quests (user_id, name, life)
          SELECT id, 'Life', true FROM account RETURNING id
        ), garden AS (
          INSERT INTO quests (user_id, name)
          SELECT id, 'Garden' FROM account RETURNING id
        )
        INSERT INTO lists (quest_id, position, name, type)
        SELECT id, 0, 'Tasks', 'task' FROM life
        UNION ALL SELECT id, 1, 'Birthdays', 'date' FROM life
        UNION ALL SELECT id, 0, 'Tasks', 'task' FROM garden`,
        );
      },
      async (database) => {
        await expect(lifePassages(database)).resolves.toStrictEqual([
          {
            email: "mabel@example.test",
            name: "Tasks",
            type: "task",
            items: 0,
          },
          {
            email: "mabel@example.test",
            name: "Birthdays",
            type: "date",
            items: 0,
          },
        ]);
        // The other quest gains no list either.
        await expect(
          database.query(
            "SELECT l.name FROM lists l JOIN quests q ON q.id = l.quest_id WHERE NOT q.life AND q.name = 'Garden'",
          ),
        ).resolves.toStrictEqual([{ name: "Tasks" }]);
      },
    );
  });
});
