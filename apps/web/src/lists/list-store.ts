import { and, desc, eq } from "drizzle-orm";
import {
  listChangeOpenTo,
  listItemOpenTo,
  listOpenTo,
  questOpenTo,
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
import { quests } from "@/db/tables/quests.ts";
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
  type NamedListSettings,
  type StartingList,
} from "./list.ts";
import { LIST_ITEM_COLUMNS } from "./quest-today.ts";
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
// task numbers. Starting items earn no experience.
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
      starting.map(({ name, type }, position) => ({
        name,
        type,
        questId,
        position,
      })),
    )
    .returning({ id: lists.id, position: lists.position });
  const ids = new Map(inserted.map(({ id, position }) => [position, id]));
  let nextTaskNumber = 1;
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
  if (nextTaskNumber > 1) {
    await tx
      .update(quests)
      .set({ nextTaskNumber })
      .where(eq(quests.id, questId));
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

async function saveList(
  user: UserId,
  questId: QuestId,
  settings: NamedListSettings,
  listId?: ListId,
): Promise<List | "invalid-text" | undefined> {
  const saved = await withAppErrors("saveList", () =>
    inTransaction(async (tx) => {
      if (
        settings.type === "essay" &&
        listId === undefined &&
        !(await lockAccountForWrite(tx, user))
      ) {
        return;
      }
      const [quest] = await tx
        .select({ id: quests.id })
        .from(quests)
        .where(and(eq(quests.id, questId), questOpenTo(user)))
        .for("update");
      if (quest === undefined) {
        return;
      }
      if (listId !== undefined) {
        const current = await readList(tx, user, questId, listId);
        if (settings.type === "essay") {
          if (current?.type !== "essay") {
            return;
          }
          const [renamed] = await tx
            .update(lists)
            .set({ name: settings.name })
            .where(eq(lists.id, listId))
            .returning();
          if (renamed !== undefined) {
            return toList(renamed);
          }
          return;
        }
        // Other list types cannot be changed into item list types.
        const from = ITEM_LIST_TYPE.safeParse(current?.type).data;
        if (current === undefined || from === undefined) {
          return;
        }
        const items = await tx
          .select(LIST_ITEM_COLUMNS)
          .from(listItems)
          .where(and(eq(listItems.listId, listId), listItemOpenTo(user)));
        const retyped = await retype(tx, { user, questId }, items, {
          from,
          to: settings.type,
        });
        if (retyped !== "saved") {
          return retyped;
        }
        if (current.type !== settings.type) {
          // Undoing an earlier change would bring back items of the old
          // type.
          await tx
            .update(listChanges)
            .set({ inverse: null })
            .where(and(eq(listChanges.listId, listId), listChangeOpenTo(user)));
        }
        const [updated] = await tx
          .update(lists)
          .set(settings)
          .where(
            and(
              eq(lists.questId, questId),
              eq(lists.id, listId),
              listOpenTo(user),
            ),
          )
          .returning();
        if (updated !== undefined) {
          return toList(updated);
        }
        return;
      }
      const [last] = await tx
        .select({ position: lists.position })
        .from(lists)
        .where(and(eq(lists.questId, questId), listOpenTo(user)))
        .orderBy(desc(lists.position))
        .limit(1);
      const [added] = await tx
        .insert(lists)
        .values({ ...settings, questId, position: (last?.position ?? -1) + 1 })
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
  expireReads({ accounts: [user], quests: [questId] });
  return saved;
}

export type { List };
export { readList, readLists, saveList, seedLists };
