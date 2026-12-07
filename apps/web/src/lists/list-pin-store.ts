// Which of a quest's lists are pinned, and in what order. Its Overview
// shows the pinned lists in full, in this order. Pins belong to the
// quest, so everyone in it shares them.
import { and, asc, eq, isNotNull, max } from "drizzle-orm";
import { listOpenTo } from "@/accounts/owner-scope.ts";
import { lockAccountForWrite } from "@/accounts/users-store.ts";
import { getDb, inTransaction, type Transaction } from "@/db/client.ts";
import { moveBefore } from "@/db/move-before.ts";
import { expireReads } from "@/db/read-cache.ts";
import { lists } from "@/db/tables/lists.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import type { QuestId, UserId } from "@/ids.ts";
import { keepQuestRead } from "@/quests/quest-reads.ts";
import { LIST_ID, type ListId } from "./list.ts";
import { lockListQuests } from "./list-moves.ts";

// The pinned place a list takes when it arrives in the quest, made there
// or moved there: the quest's first list starts pinned, and any other
// starts unpinned. Call it before the list is in the quest.
async function arrivingPin(
  tx: Transaction,
  questId: QuestId,
): Promise<0 | null> {
  const [other] = await tx
    .select({ id: lists.id })
    .from(lists)
    .where(eq(lists.questId, questId))
    .limit(1);
  if (other === undefined) {
    return 0;
  }
  return null;
}

// The quest's pinned lists, in their pinned order.
async function readListPins(user: UserId, questId: QuestId): Promise<ListId[]> {
  "use cache";
  keepQuestRead(user, questId);
  return await withAppErrors("readListPins", async () => {
    const rows = await getDb()
      .select({ id: lists.id })
      .from(lists)
      .where(
        and(
          eq(lists.questId, questId),
          isNotNull(lists.pinnedPosition),
          listOpenTo(user),
        ),
      )
      .orderBy(asc(lists.pinnedPosition), asc(lists.position));
    return rows.map(({ id }) => LIST_ID.parse(id));
  });
}

// Runs change on the quest's pinned lists, in order, once the quest is
// locked against other pin changes, and expires the quest's reads when it
// changed them. "missing" when the quest isn't open to user.
async function changePins(
  name: string,
  user: UserId,
  questId: QuestId,
  change: (
    tx: Transaction,
    pinned: readonly ListId[],
  ) => Promise<"saved" | "unchanged" | "missing">,
): Promise<"saved" | "unchanged" | "missing"> {
  const outcome = await withAppErrors(name, () =>
    inTransaction(async (tx) => {
      if (!(await lockAccountForWrite(tx, user))) {
        return "missing";
      }
      const locked = await lockListQuests(tx, user, [questId]);
      if (locked.length === 0) {
        return "missing";
      }
      const rows = await tx
        .select({ id: lists.id })
        .from(lists)
        .where(and(eq(lists.questId, questId), isNotNull(lists.pinnedPosition)))
        .orderBy(asc(lists.pinnedPosition), asc(lists.position));
      return await change(
        tx,
        rows.map(({ id }) => LIST_ID.parse(id)),
      );
    }),
  );
  if (outcome === "saved") {
    expireReads({ quests: [questId] });
  }
  return outcome;
}

// Pins the list after the quest's other pinned lists, or unpins it.
// Pinning a pinned list or unpinning an unpinned one leaves it as it is.
// "missing" when the list isn't in a quest open to user.
function pinList(
  user: UserId,
  questId: QuestId,
  listId: ListId,
  pinned: boolean,
): Promise<"saved" | "unchanged" | "missing"> {
  return changePins("pinList", user, questId, async (tx, pins) => {
    const here = and(eq(lists.questId, questId), eq(lists.id, listId));
    const [list] = await tx.select({ id: lists.id }).from(lists).where(here);
    if (list === undefined) {
      return "missing";
    }
    if (pins.includes(listId) === pinned) {
      return "unchanged";
    }
    let pinnedPosition: number | null = null;
    if (pinned) {
      const [last] = await tx
        .select({ place: max(lists.pinnedPosition) })
        .from(lists)
        .where(eq(lists.questId, questId));
      pinnedPosition = (last?.place ?? -1) + 1;
    }
    await tx.update(lists).set({ pinnedPosition }).where(here);
    return "saved";
  });
}

// Moves a pinned list to just before the pinned list before, or after the
// last when before is undefined. "missing" when either isn't pinned in a
// quest open to user.
function placePinnedList(
  user: UserId,
  questId: QuestId,
  listId: ListId,
  before: ListId | undefined,
): Promise<"saved" | "unchanged" | "missing"> {
  return changePins("placePinnedList", user, questId, async (tx, pins) => {
    const pinnedPosition = moveBefore(lists.id, pins, listId, before);
    if (typeof pinnedPosition === "string") {
      return pinnedPosition;
    }
    await tx
      .update(lists)
      .set({ pinnedPosition })
      .where(and(eq(lists.questId, questId), isNotNull(lists.pinnedPosition)));
    return "saved";
  });
}

export { arrivingPin, pinList, placePinnedList, readListPins };
