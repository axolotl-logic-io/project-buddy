import { and, asc, desc, eq, gt, gte, inArray, sql } from "drizzle-orm";
import { listItemOpenTo, questOpenTo } from "@/accounts/owner-scope.ts";
import type { Transaction } from "@/db/client.ts";
import { events } from "@/db/tables/events.ts";
import { listItems } from "@/db/tables/lists.ts";
import { quests } from "@/db/tables/quests.ts";
import { tallyDays } from "@/db/tables/tallies.ts";
import { users } from "@/db/tables/users.ts";
import type { QuestId, UserId } from "@/ids.ts";
import { LIST_ITEM_ID, type ListItemId } from "./list-item.ts";

type QuestRow = Pick<typeof quests.$inferSelect, "id" | "status">;

// Both quests must be open to the mover. Lock them in the same order for
// opposing moves, before reading or changing their lists.
async function lockListQuests(
  tx: Transaction,
  user: UserId,
  ids: readonly QuestId[],
): Promise<QuestRow[]> {
  const locked = await tx
    .select({
      id: quests.id,
      status: quests.status,
    })
    .from(quests)
    .where(and(inArray(quests.id, [...ids]), questOpenTo(user)))
    .orderBy(asc(quests.id))
    .for("update");
  // Membership may have changed while a removal held a quest lock.
  if (locked.length === 0) {
    return [];
  }
  const open = await tx
    .select({ id: quests.id })
    .from(quests)
    .where(
      and(
        inArray(
          quests.id,
          locked.map(({ id }) => id),
        ),
        questOpenTo(user),
      ),
    );
  const allowed = new Set(open.map(({ id }) => id));
  return locked.filter(({ id }) => allowed.has(id));
}

type SplitPart = Omit<typeof listItems.$inferInsert, "position">;
type Row = typeof listItems.$inferSelect;
type ListPosition = Pick<Row, "listId" | "position">;

function listScope(user: UserId, listId: string): ReturnType<typeof and> {
  return and(eq(listItems.listId, listId), listItemOpenTo(user));
}

async function nextItem(
  tx: Transaction,
  user: UserId,
  { listId, position }: ListPosition,
): Promise<ListItemId | undefined> {
  const [next] = await tx
    .select({ id: listItems.id })
    .from(listItems)
    .where(and(listScope(user, listId), gt(listItems.position, position)))
    .orderBy(asc(listItems.position), asc(listItems.id))
    .limit(1);
  return LIST_ITEM_ID.safeParse(next?.id).data;
}

// Inserts before the saved neighbour if it is still in the list, or at
// the end. Callers hold the quest lock while they make room and write.
async function insertionPosition(
  tx: Transaction,
  user: UserId,
  listId: string,
  neighbour?: ListItemId,
): Promise<number> {
  const scope = listScope(user, listId);
  if (neighbour !== undefined) {
    const [anchor] = await tx
      .select({ position: listItems.position })
      .from(listItems)
      .where(and(scope, eq(listItems.id, neighbour)));
    if (anchor !== undefined) {
      await tx
        .update(listItems)
        .set({ position: sql`${listItems.position} + 1` })
        .where(and(scope, gte(listItems.position, anchor.position)));
      return anchor.position;
    }
  }
  const [last] = await tx
    .select({ position: listItems.position })
    .from(listItems)
    .where(scope)
    .orderBy(desc(listItems.position))
    .limit(1);
  return (last?.position ?? -1) + 1;
}

// Both a new split and Redo insert consecutive parts after the first one.
async function insertSplitParts(
  tx: Transaction,
  user: UserId,
  { listId, position }: ListPosition,
  parts: readonly SplitPart[],
): Promise<Row[]> {
  await tx
    .update(listItems)
    .set({ position: sql`${listItems.position} + ${parts.length}::integer` })
    .where(and(listScope(user, listId), gt(listItems.position, position)));
  const added = await tx
    .insert(listItems)
    .values(
      parts.map((part, offset) => ({
        ...part,
        position: position + 1 + offset,
      })),
    )
    .returning();
  return added.sort((a, b) => a.position - b.position);
}

async function reserveTaskNumbers(
  tx: Transaction,
  questId: QuestId,
  count: number,
): Promise<number> {
  const [quest] = await tx
    .update(quests)
    .set({ nextTaskNumber: sql`${quests.nextTaskNumber} + ${count}` })
    .where(eq(quests.id, questId))
    .returning({ next: quests.nextTaskNumber });
  if (quest === undefined) {
    throw new Error("The locked quest is missing");
  }
  return quest.next - count;
}

type MovingItem = Pick<typeof listItems.$inferSelect, "id" | "taskNumber">;

// Check-offs keep their owner and times. Their calendar dates serve the
// moved task's streak, while fight replay uses where they were earned.
async function moveItemHistory(
  tx: Transaction,
  {
    source,
    destination,
  }: { readonly source: QuestId; readonly destination: QuestId },
  item: MovingItem,
  taskNumber: number | null,
): Promise<void> {
  await tx
    .update(tallyDays)
    .set({ questId: destination })
    .where(
      and(eq(tallyDays.questId, source), eq(tallyDays.listItemId, item.id)),
    );
  if (item.taskNumber === null || taskNumber === null) {
    return;
  }
  const zone = tx
    .select({ zone: users.timeZone })
    .from(quests)
    .innerJoin(users, eq(quests.userId, users.id))
    .where(eq(quests.id, source));
  await tx
    .update(events)
    .set({
      questId: destination,
      source: String(taskNumber),
      earnedQuestId: sql`case when ${events.earnedSource} is null then ${events.questId} else ${events.earnedQuestId} end`,
      earnedSource: sql`coalesce(${events.earnedSource}, ${events.source})`,
      checkOffDay: sql`coalesce(${events.checkOffDay}, (${events.gainedAt} at time zone (${zone}))::date)`,
    })
    .where(
      and(
        eq(events.questId, source),
        eq(events.event, "checking-off"),
        eq(events.source, String(item.taskNumber)),
      ),
    );
}

export {
  insertionPosition,
  insertSplitParts,
  lockListQuests,
  moveItemHistory,
  nextItem,
  reserveTaskNumbers,
};
