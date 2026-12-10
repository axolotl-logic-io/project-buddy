import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import {
  listChangeOpenTo,
  listItemOpenTo,
  listOpenTo,
} from "@/accounts/owner-scope.ts";
import { lockAccountForWrite } from "@/accounts/users-store.ts";
import {
  type Database,
  getDb,
  inTransaction,
  type Transaction,
} from "@/db/client.ts";
import { expireReads } from "@/db/read-cache.ts";
import { listChanges } from "@/db/tables/list-changes.ts";
import { listItems, lists } from "@/db/tables/lists.ts";
import { performances } from "@/db/tables/performances.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import { recordEvents } from "@/experience/experience-store.ts";
import type { QuestId, UserId } from "@/ids.ts";
import { keepQuestRead } from "@/quests/quest-reads.ts";
import {
  ITEM_LIST_TYPE,
  LIST_ID,
  LIST_TYPE,
  type ListId,
  type ListType,
  listItemText,
  type NamedListSettings,
  type StartingList,
} from "./list.ts";
import {
  lockListQuests,
  moveItemHistory,
  reserveTaskNumbers,
} from "./list-moves.ts";
import {
  findListNameConflict,
  type ListNameConflict,
} from "./list-name-store.ts";
import { arrivingPin } from "./list-pin-store.ts";
import { LIST_ITEM_COLUMNS, questTodayOf } from "./quest-today.ts";
import { retype } from "./retype.ts";

interface List {
  readonly id: ListId;
  readonly name: string;
  readonly type: ListType;
  readonly position: number;
  readonly version: number;
}

function toList(row: typeof lists.$inferSelect): List {
  return {
    name: row.name,
    type: LIST_TYPE.parse(row.type),
    id: LIST_ID.parse(row.id),
    position: row.position,
    version: row.version,
  };
}

// Gives a new quest its starting lists and items in order, with consecutive
// task numbers. The first list starts pinned. Starting items earn no
// experience.
async function seedLists(
  tx: Transaction,
  questId: QuestId,
  starting: readonly StartingList[],
): Promise<void> {
  if (starting.length === 0) {
    return;
  }
  const inserted = await tx
    .insert(lists)
    .values(
      starting.map(({ name, type }, position) => {
        let pinnedPosition: number | null = null;
        if (position === 0) {
          pinnedPosition = 0;
        }
        return { name, type, questId, position, pinnedPosition };
      }),
    )
    .returning({ id: lists.id, position: lists.position });
  const ids = new Map(inserted.map(({ id, position }) => [position, id]));
  const taskCount = starting
    .filter(({ type }) => type === "task")
    .reduce((count, { items }) => count + (items?.length ?? 0), 0);
  let nextTaskNumber = 0;
  if (taskCount > 0) {
    nextTaskNumber = await reserveTaskNumbers(tx, questId, taskCount);
  }
  const rows = starting.flatMap(({ items, type }, listPosition) => {
    const listId = ids.get(listPosition);
    if (listId === undefined) {
      throw new Error("Inserting a starting list returned no list");
    }
    return (items ?? []).map(({ text, day }, position) => {
      let taskNumber: number | undefined;
      if (type === "task") {
        taskNumber = nextTaskNumber;
        nextTaskNumber += 1;
      }
      return { questId, listId, position, text, day, taskNumber };
    });
  });
  if (rows.length > 0) {
    await tx.insert(listItems).values(rows);
  }
}

async function readLists(user: UserId, questId: QuestId): Promise<List[]> {
  "use cache";
  keepQuestRead(user, questId);
  return await withAppErrors("readLists", async () => {
    const rows = await getDb()
      .select()
      .from(lists)
      .where(and(eq(lists.questId, questId), listOpenTo(user)))
      .orderBy(lists.position);
    return rows.map(toList);
  });
}

async function readList(
  db: Database,
  user: UserId,
  questId: QuestId,
  listId: ListId,
): Promise<List | undefined> {
  const [row] = await db
    .select()
    .from(lists)
    .where(
      and(eq(lists.questId, questId), eq(lists.id, listId), listOpenTo(user)),
    );
  if (row === undefined) {
    return undefined;
  }
  return toList(row);
}

async function endPosition(
  tx: Transaction,
  user: UserId,
  questId: QuestId,
): Promise<number> {
  const [last] = await tx
    .select({ position: lists.position })
    .from(lists)
    .where(and(eq(lists.questId, questId), listOpenTo(user)))
    .orderBy(desc(lists.position))
    .limit(1);
  return (last?.position ?? -1) + 1;
}

interface ListEdit {
  readonly listId?: ListId | undefined;
  readonly destination?: QuestId | undefined;
}

function saveList(
  user: UserId,
  questId: QuestId,
  settings: NamedListSettings,
  edit?: {
    readonly listId?: ListId | undefined;
    readonly destination?: undefined;
  },
): Promise<List | ListNameConflict | "invalid-text" | undefined>;
function saveList(
  user: UserId,
  questId: QuestId,
  settings: NamedListSettings,
  edit: ListEdit,
): Promise<
  List | ListNameConflict | "invalid-text" | "running-performance" | undefined
>;
async function saveList(
  user: UserId,
  questId: QuestId,
  settings: NamedListSettings,
  { listId, destination = questId }: ListEdit = {},
): Promise<
  List | ListNameConflict | "invalid-text" | "running-performance" | undefined
> {
  const saved = await withAppErrors("saveList", () =>
    inTransaction(async (tx) => {
      if (!(await lockAccountForWrite(tx, user))) {
        return;
      }
      const across = destination !== questId;
      const locked = await lockListQuests(tx, user, [questId, destination]);
      if (across) {
        if (
          listId === undefined ||
          settings.type === "essay" ||
          locked.length !== 2 ||
          !locked.some(
            ({ id, status }) => id === destination && status === "active",
          )
        ) {
          return;
        }
        const [running] = await tx
          .select({ id: performances.id })
          .from(performances)
          .where(
            and(
              eq(performances.questId, questId),
              eq(performances.listId, listId),
              isNull(performances.endedAt),
            ),
          );
        if (running !== undefined) {
          return "running-performance";
        }
      } else if (locked.length === 0) {
        return;
      }
      let current: List | undefined;
      if (listId !== undefined) {
        current = await readList(tx, user, questId, listId);
        if (current === undefined) {
          return;
        }
      }
      // A list moving to another quest takes its name there.
      const conflict = await findListNameConflict(
        tx,
        destination,
        settings.name,
        listId,
      );
      if (conflict !== undefined) {
        return conflict;
      }
      if (current !== undefined) {
        const { id } = current;
        if (settings.type === "essay") {
          if (current.type !== "essay") {
            return;
          }
          const [renamed] = await tx
            .update(lists)
            .set({ name: settings.name })
            .where(eq(lists.id, id))
            .returning();
          if (renamed !== undefined) {
            return toList(renamed);
          }
          return;
        }
        // Other list types cannot be changed into item list types.
        const from = ITEM_LIST_TYPE.safeParse(current.type).data;
        if (from === undefined) {
          return;
        }
        const items = await tx
          .select(LIST_ITEM_COLUMNS)
          .from(listItems)
          .where(and(eq(listItems.listId, id), listItemOpenTo(user)))
          .orderBy(asc(listItems.position), asc(listItems.id))
          .for("update");
        let retyped: "saved" | "invalid-text" = "saved";
        const becomesTask =
          across && from !== "task" && settings.type === "task";
        if (!becomesTask) {
          retyped = await retype(tx, { user, questId }, items, {
            from,
            to: settings.type,
          });
        } else if (
          items.some(
            ({ text }) => !listItemText("task").safeParse(text).success,
          )
        ) {
          retyped = "invalid-text";
        }
        if (retyped !== "saved") {
          return retyped;
        }
        if (across) {
          // The parent and all its items change quests in this transaction.
          await tx.execute(
            sql`set constraints list_items_quest_id_list_id_lists_quest_id_id_fk deferred`,
          );
          let first: number | undefined;
          if (settings.type === "task" && !becomesTask && items.length > 0) {
            first = await reserveTaskNumbers(tx, destination, items.length);
          }
          await Promise.all(
            items.map(async (item, index) => {
              let taskNumber: number | null = null;
              if (first !== undefined) {
                taskNumber = first + index;
              }
              await moveItemHistory(
                tx,
                { source: questId, destination },
                item,
                taskNumber,
              );
              let day: ReturnType<typeof questTodayOf> | undefined;
              if (from !== "date" && settings.type === "date") {
                day = questTodayOf(destination);
              }
              await tx
                .update(listItems)
                .set({
                  day,
                  questId: destination,
                  taskNumber,
                  movedAt: sql`now()`,
                })
                .where(and(eq(listItems.id, item.id), listItemOpenTo(user)));
            }),
          );
          if (becomesTask) {
            await retype(tx, { user, questId: destination }, items, {
              from,
              to: "task",
            });
          }
        }
        if (current.type !== settings.type || across) {
          // Undoing an earlier change would bring back items of the old
          // type.
          await tx
            .update(listChanges)
            .set({ inverse: null })
            .where(and(eq(listChanges.listId, id), listChangeOpenTo(user)));
        }
        let { position } = current;
        // A list keeps its pin in its quest, and arrives in another as a
        // new list does.
        let pinnedPosition: number | null | undefined;
        let pinnedRow: null | undefined;
        if (across) {
          pinnedRow = null;
          position = await endPosition(tx, user, destination);
          pinnedPosition = await arrivingPin(tx, destination);
        }
        const [updated] = await tx
          .update(lists)
          .set({
            ...settings,
            questId: destination,
            position,
            pinnedPosition,
            pinnedRow,
          })
          .where(
            and(eq(lists.questId, questId), eq(lists.id, id), listOpenTo(user)),
          )
          .returning();
        if (updated !== undefined) {
          return toList(updated);
        }
        return;
      }
      const position = await endPosition(tx, user, questId);
      const pinnedPosition = await arrivingPin(tx, questId);
      const [added] = await tx
        .insert(lists)
        .values({ ...settings, questId, position, pinnedPosition })
        .returning();
      if (added === undefined) {
        throw new Error("Inserting a list returned no list");
      }
      if (settings.type === "essay") {
        await recordEvents(tx, { user, questId }, "adding", [added.id]);
      }
      return toList(added);
    }),
  );
  if (typeof saved === "object" && "id" in saved) {
    expireReads({ accounts: [user], quests: [questId, destination] });
  }
  return saved;
}

export type { List };
export { readList, readLists, saveList, seedLists, toList };
