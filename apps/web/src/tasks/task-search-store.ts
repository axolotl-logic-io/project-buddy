// Finding tasks across the user's quests by text, or open tasks in Active
// quests when browsing Tasks Available.
import { and, asc, eq, not, sql } from "drizzle-orm";
import {
  listItemOpenTo,
  listOpenTo,
  questOpenTo,
} from "@/accounts/owner-scope.ts";
import { getDb } from "@/db/client.ts";
import { databaseNow } from "@/db/database-clock.ts";
import { listItems, lists } from "@/db/tables/lists.ts";
import { quests } from "@/db/tables/quests.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import { parseQuestId, type QuestId, type UserId } from "@/ids.ts";
import { LIST_ID, type ListId } from "@/lists/list.ts";
import { LIST_ITEM_ID, type ListItemId } from "@/lists/list-item.ts";
import { CHECKED_OFF_NOW, QUEST_TODAY } from "@/lists/quest-today.ts";
import { keepQuestsReadToday } from "@/quests/quest-reads.ts";
import { SHARING_COLUMNS, sharingOf } from "@/quests/quest-sharing.ts";
import { readTaskHistory } from "@/streaks/streak-store.ts";
import { type Cadence, streakChains } from "@/streaks/streaks.ts";

// The most tasks one search finds.
const MAX_FOUND_TASKS = 200;

// The characters a LIKE pattern gives a meaning, escaped to match
// themselves.
const LIKE_SPECIAL = /[\\%_]/gu;

// A task whose text holds the search, with its quest.
interface FoundTask {
  readonly id: ListItemId;
  readonly listId: ListId;
  readonly text: string;
  readonly quest: {
    readonly id: QuestId;
    readonly name: string;
    // Whether anyone but its owner is in it.
    readonly shared: boolean;
  };
  // Checked off now: a one-off task once checked off, a recurring one in
  // its day, week or month.
  readonly done: boolean;
  // A one-off task checked off before today.
  readonly earlier: boolean;
  // How often a recurring task repeats, and its run of periods done; a
  // one-off task has none.
  readonly repeats: Repeats | undefined;
}

interface Repeats {
  readonly cadence: Cadence;
  readonly streak: number;
}

// The streak of each found recurring task at the instant now, read once
// for each quest.
async function withStreaks(
  user: UserId,
  now: Date,
  found: readonly (Omit<FoundTask, "repeats"> & {
    readonly number: number | null;
    readonly createdAt: Date;
    readonly recurring: boolean;
    readonly cadence: Cadence;
  })[],
): Promise<FoundTask[]> {
  const questIds = new Set(
    found.filter(({ recurring }) => recurring).map(({ quest }) => quest.id),
  );
  const histories = new Map(
    await Promise.all(
      [...questIds].map(
        async (id) => [id, await readTaskHistory(user, id, now)] as const,
      ),
    ),
  );
  return found.map(({ number, createdAt, recurring, cadence, ...task }) => {
    const history = histories.get(task.quest.id);
    if (!recurring || number === null || history === undefined) {
      return { ...task, repeats: undefined };
    }
    const chain = streakChains(history, [
      { ...task, number, createdAt, cadence },
    ]);
    return {
      ...task,
      repeats: { cadence, streak: chain.get(number)?.streak ?? 0 },
    };
  });
}

// An empty search finds open tasks in Active quests. A text search finds
// tasks by case-insensitive match, with open and recent check-offs first.
async function searchTasks(
  user: UserId,
  search: string,
): Promise<readonly FoundTask[]> {
  "use cache";
  await keepQuestsReadToday(user);
  return await withAppErrors("searchTasks", async () => {
    let matches = and(eq(quests.status, "active"), not(CHECKED_OFF_NOW));
    const pattern = `%${search.replaceAll(LIKE_SPECIAL, "\\$&")}%`;
    if (search !== "") {
      matches = sql`${listItems.text} ilike ${pattern}`;
    }
    const earlier = sql<boolean>`(${listItems.checkedOff} and not ${listItems.recurring} and ${listItems.checkedOffOn} is distinct from ${QUEST_TODAY})`;
    const rows = await getDb()
      .select({
        id: listItems.id,
        listId: listItems.listId,
        text: listItems.text,
        number: listItems.taskNumber,
        createdAt: listItems.createdAt,
        recurring: listItems.recurring,
        cadence: listItems.cadence,
        done: CHECKED_OFF_NOW.mapWith(Boolean),
        earlier: earlier.mapWith(Boolean),
        questId: quests.id,
        questName: quests.name,
        ...SHARING_COLUMNS,
      })
      .from(listItems)
      .innerJoin(lists, eq(lists.id, listItems.listId))
      .innerJoin(quests, eq(quests.id, listItems.questId))
      .where(
        and(
          questOpenTo(user),
          listOpenTo(user),
          listItemOpenTo(user),
          eq(lists.type, "task"),
          matches,
        ),
      )
      .orderBy(
        asc(earlier),
        asc(CHECKED_OFF_NOW),
        asc(quests.createdAt),
        asc(quests.id),
        asc(lists.position),
        asc(listItems.position),
        asc(listItems.id),
      )
      .limit(MAX_FOUND_TASKS);
    return withStreaks(
      user,
      await databaseNow(),
      rows.flatMap(({ questId, questName, id, listId, ...row }) => {
        const parsed = parseQuestId(questId);
        if (parsed === undefined) {
          return [];
        }
        return [
          {
            id: LIST_ITEM_ID.parse(id),
            listId: LIST_ID.parse(listId),
            text: row.text,
            number: row.number,
            createdAt: row.createdAt,
            recurring: row.recurring,
            cadence: row.cadence,
            done: row.done,
            earlier: row.earlier,
            quest: {
              id: parsed,
              name: questName,
              shared: sharingOf(user, row).kind !== "private",
            },
          },
        ];
      }),
    );
  });
}

export type { FoundTask, Repeats };
export { searchTasks };
