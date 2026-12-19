import { and, asc, desc, eq, gt, gte, sql } from "drizzle-orm";
import type { Transaction } from "@/server/infrastructure/db/client.ts";
import { spellOpenTo } from "@/server/infrastructure/db/owner-scope.ts";
import { events } from "@/server/infrastructure/db/tables/events.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import { spells } from "@/server/infrastructure/db/tables/passages.ts";
import { tallyDays } from "@/server/infrastructure/db/tables/tallies.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import type { GrimoireId, UserId } from "@/shared/domain/ids.ts";
import { SPELL_ID, type SpellId } from "@/shared/domain/passages/spell.ts";

type SplitPart = Omit<typeof spells.$inferInsert, "position">;
type Row = typeof spells.$inferSelect;
type PassagePosition = Pick<Row, "listId" | "position">;

function passageScope(user: UserId, listId: string): ReturnType<typeof and> {
  return and(eq(spells.listId, listId), spellOpenTo(user));
}

async function nextItem(
  tx: Transaction,
  user: UserId,
  { listId, position }: PassagePosition,
): Promise<SpellId | undefined> {
  const [next] = await tx
    .select({ id: spells.id })
    .from(spells)
    .where(and(passageScope(user, listId), gt(spells.position, position)))
    .orderBy(asc(spells.position), asc(spells.id))
    .limit(1);
  return SPELL_ID.safeParse(next?.id).data;
}

// Inserts before the saved neighbour if it is still in the list, or at
// the end. Callers hold the quest lock while they make room and write.
async function insertionPosition(
  tx: Transaction,
  user: UserId,
  listId: string,
  neighbour?: SpellId,
): Promise<number> {
  const scope = passageScope(user, listId);
  if (neighbour !== undefined) {
    const [anchor] = await tx
      .select({ position: spells.position })
      .from(spells)
      .where(and(scope, eq(spells.id, neighbour)));
    if (anchor !== undefined) {
      await tx
        .update(spells)
        .set({ position: sql`${spells.position} + 1` })
        .where(and(scope, gte(spells.position, anchor.position)));
      return anchor.position;
    }
  }
  const [last] = await tx
    .select({ position: spells.position })
    .from(spells)
    .where(scope)
    .orderBy(desc(spells.position))
    .limit(1);
  return (last?.position ?? -1) + 1;
}

// Both a new split and Redo insert consecutive parts after the first one.
async function insertSplitParts(
  tx: Transaction,
  user: UserId,
  { listId, position }: PassagePosition,
  parts: readonly SplitPart[],
): Promise<Row[]> {
  await tx
    .update(spells)
    .set({ position: sql`${spells.position} + ${parts.length}::integer` })
    .where(and(passageScope(user, listId), gt(spells.position, position)));
  const added = await tx
    .insert(spells)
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
  questId: GrimoireId,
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

type MovingItem = Pick<typeof spells.$inferSelect, "id" | "taskNumber">;

// Check-offs keep their owner and times. Their calendar dates serve the
// moved task's streak, while fight replay uses where they were earned.
async function moveItemHistory(
  tx: Transaction,
  {
    source,
    destination,
  }: { readonly source: GrimoireId; readonly destination: GrimoireId },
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
  moveItemHistory,
  nextItem,
  reserveTaskNumbers,
};
