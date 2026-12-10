import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type pg from "pg";
import { listItems, lists } from "../../src/db/tables/lists.ts";
import { quests } from "../../src/db/tables/quests.ts";
import { users } from "../../src/db/tables/users.ts";
import type { ItemListType } from "../../src/lists/list.ts";
import type { Cadence } from "../../src/streaks/streaks.ts";

// This stable ID lets concurrent sign-in commands agree on one example and
// keeps later sign-ins from changing it, even after it has been renamed.
const EXAMPLE_QUEST_ID = "7bc0165b-a767-45c3-a1bd-58d1a7823423";

interface ExampleImprint {
  readonly text: string;
  readonly cadence?: Cadence;
  readonly daysFromToday?: number;
}

interface ExampleScroll {
  readonly type: ItemListType;
  readonly name: string;
  readonly pinned?: boolean;
  readonly imprints: readonly ExampleImprint[];
}

const EXAMPLE_SCROLLS: readonly ExampleScroll[] = [
  {
    type: "task",
    name: "Garden tasks",
    pinned: true,
    imprints: [
      { text: "Measure the balcony for planters" },
      { text: "Pick up potting soil" },
      { text: "Check whether the seedlings need water", cadence: "daily" },
      { text: "Rotate the pots toward the light", cadence: "weekly" },
      { text: "Review the planting plan", cadence: "monthly" },
    ],
  },
  {
    type: "plain",
    name: "Plant ideas",
    imprints: [
      { text: "Basil for the sunny corner" },
      { text: "Mint in a pot of its own" },
    ],
  },
  {
    type: "quick-note",
    name: "Garden journal",
    imprints: [
      {
        text: "The balcony gets direct sun until early afternoon.\nThe corner by the door stays cooler.",
      },
    ],
  },
  {
    type: "tally",
    name: "Seedlings planted",
    imprints: [{ text: "Herbs" }, { text: "Flowers" }],
  },
  {
    type: "date",
    name: "Garden dates",
    pinned: true,
    imprints: [
      { text: "Plan the first round of planting", daysFromToday: -3 },
      { text: "Start seeds indoors", daysFromToday: 0 },
      { text: "Visit the seed swap", daysFromToday: 7 },
    ],
  },
];

// Adds the example once, in the same transaction as the developer sign-in link.
async function seedExampleQuest(
  client: pg.Client,
  userId: string,
): Promise<void> {
  const db = drizzle({ client });
  const [quest] = await db
    .insert(quests)
    .values({
      id: EXAMPLE_QUEST_ID,
      userId,
      name: "Example · Plan a balcony garden",
    })
    .onConflictDoNothing({ target: quests.id })
    .returning({ id: quests.id });
  if (quest === undefined) {
    return;
  }

  const scrolls = await db
    .insert(lists)
    .values(
      EXAMPLE_SCROLLS.map(({ name, type, pinned }, position) => {
        let pinnedPosition: number | null = null;
        if (pinned === true) {
          pinnedPosition = position;
        }
        return { questId: quest.id, name, type, position, pinnedPosition };
      }),
    )
    .returning({ id: lists.id, position: lists.position });
  const scrollIds = new Map(scrolls.map(({ id, position }) => [position, id]));
  const today = sql`(
    now() AT TIME ZONE (SELECT ${users.timeZone} FROM ${users} WHERE ${users.id} = ${userId})
  )::date`;

  let nextTaskNumber = 1;
  const items = EXAMPLE_SCROLLS.flatMap(
    ({ type, imprints }, scrollPosition) => {
      const listId = scrollIds.get(scrollPosition);
      if (listId === undefined) {
        throw new Error("The example scroll was not saved.");
      }
      return imprints.map(({ text, cadence, daysFromToday }, position) => {
        let taskNumber: number | undefined;
        if (type === "task") {
          taskNumber = nextTaskNumber;
          nextTaskNumber += 1;
        }
        let day: typeof today | undefined;
        if (daysFromToday !== undefined) {
          day = sql`${today} + ${daysFromToday}::int`;
        }
        let recurringSince: typeof today | undefined;
        if (cadence !== undefined) {
          recurringSince = sql`now()`;
        }
        return {
          questId: quest.id,
          listId,
          position,
          text,
          taskNumber,
          day,
          cadence,
          recurring: cadence !== undefined,
          recurringSince,
        };
      });
    },
  );
  await db.insert(listItems).values(items);
  await db
    .update(quests)
    .set({ nextTaskNumber })
    .where(eq(quests.id, quest.id));
}

export { seedExampleQuest };
