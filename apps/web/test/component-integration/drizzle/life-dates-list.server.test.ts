// Issue #1326's migration scenarios, one test each: drizzle/
// 0103_life_dates_list.sql gives every Life that has no Dates list an
// empty one named Dates, after its other lists, and changes nothing else.
// Each test seeds a database of its own at the migrations before it, as the
// site left it, then applies the rest as a release does.
import { copyFile, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { openPool } from "@/db/client.ts";
import { scratchDatabase } from "../../../scripts/db/database-names.ts";
import {
  dropDatabase,
  resetDatabase,
} from "../../../scripts/db/local-databases.ts";
import {
  applyMigrations,
  MIGRATIONS_FOLDER,
} from "../../../scripts/db/migrations.ts";
import {
  ensureScratchDirectory,
  scratchDirectory,
} from "../../support/scratch-directory.mts";

// The migration under test.
const LIFE_DATES_MIGRATION = "0103_life_dates_list";
// The site's migration journal, as far as these tests read it.
const JOURNAL = z.looseObject({
  entries: z.array(z.looseObject({ tag: z.string() })),
});
const LIFE_LIST = z.object({
  email: z.string(),
  name: z.string(),
  type: z.string(),
  items: z.number(),
});
type LifeList = z.infer<typeof LIFE_LIST>;

interface OldDatabase {
  readonly query: (sql: string) => Promise<unknown[]>;
}

// Writes into folder the site's migrations before the one under test.
async function migrationsBefore(folder: string): Promise<void> {
  const journal = JOURNAL.parse(
    JSON.parse(
      await readFile(join(MIGRATIONS_FOLDER, "meta", "_journal.json"), "utf8"),
    ),
  );
  const index = journal.entries.findIndex(
    ({ tag }) => tag === LIFE_DATES_MIGRATION,
  );
  if (index < 0) {
    throw new Error(`The journal has no ${LIFE_DATES_MIGRATION}`);
  }
  const entries = journal.entries.slice(0, index);
  ensureScratchDirectory(join(folder, "meta"));
  await Promise.all(
    entries.map(({ tag }) =>
      copyFile(
        join(MIGRATIONS_FOLDER, `${tag}.sql`),
        join(folder, `${tag}.sql`),
      ),
    ),
  );
  await writeFile(
    join(folder, "meta", "_journal.json"),
    JSON.stringify({ ...journal, entries }),
  );
}

// Seeds a database of the test's own at the migrations before the one
// under test, migrates it, and checks it. Dropped when the test ends.
async function migrated(
  seed: (database: OldDatabase) => Promise<void>,
  check: (database: OldDatabase) => Promise<void>,
): Promise<void> {
  // The file's tests run one at a time, so they share the one name.
  const database = scratchDatabase("life_dates");
  const folder = scratchDirectory("pb-life-dates");
  const pool = openPool(database.url);
  const old: OldDatabase = {
    query: async (sql: string): Promise<unknown[]> =>
      (await pool.query<Record<string, unknown>>(sql)).rows,
  };
  try {
    await migrationsBefore(folder);
    await resetDatabase(database, folder);
    await seed(old);
    await applyMigrations(database.url);
    await check(old);
  } finally {
    try {
      await pool.end();
    } finally {
      await Promise.all([
        dropDatabase(database),
        rm(folder, { recursive: true }),
      ]);
    }
  }
}

// The lists of each Life the test seeded, by its owner's email and in
// order, with how many list items each has. Earlier migrations seed an
// account of their own, which this leaves out.
async function lifeLists(database: OldDatabase): Promise<LifeList[]> {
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
  return z.array(LIFE_LIST).parse(rows);
}

describe("life dates list", () => {
  test("an existing Life gains a Dates list", async () => {
    expect.hasAssertions();

    await migrated(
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
        await expect(lifeLists(database)).resolves.toStrictEqual([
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
        await expect(lifeLists(database)).resolves.toStrictEqual([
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
