// Which lists a quest pins and how they are arranged on its Overview.
import { and, asc, desc, eq, isNotNull, max, sql } from "drizzle-orm";
import { listOpenTo } from "@/accounts/owner-scope.ts";
import { lockAccountForWrite } from "@/accounts/users-store.ts";
import { getDb, inTransaction, type Transaction } from "@/db/client.ts";
import { expireReads } from "@/db/read-cache.ts";
import { lists } from "@/db/tables/lists.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import type { QuestId, UserId } from "@/ids.ts";
import { keepQuestRead } from "@/quests/quest-reads.ts";
import { LIST_ID, type ListId } from "./list.ts";
import { lockListQuests } from "./list-moves.ts";
import {
  type ListPin,
  type PinEdge,
  withPinChange,
} from "./list-pin-layout.ts";

// The next list position in a locked quest. Its first list starts pinned.
async function arrivingListPlacement(
  tx: Transaction,
  questId: QuestId,
): Promise<{ readonly position: number; readonly pinnedPosition: 0 | null }> {
  const [last] = await tx
    .select({ position: lists.position })
    .from(lists)
    .where(eq(lists.questId, questId))
    .orderBy(desc(lists.position))
    .limit(1);
  if (last === undefined) {
    return { position: 0, pinnedPosition: 0 };
  }
  return { position: last.position + 1, pinnedPosition: null };
}

// The quest's pinned lists, in their pinned order.
async function readListPins(
  user: UserId,
  questId: QuestId,
): Promise<ListPin[]> {
  "use cache";
  keepQuestRead(user, questId);
  return await withAppErrors("readListPins", async () => {
    const rows = await getDb()
      .select({ id: lists.id, row: lists.pinnedRow })
      .from(lists)
      .where(
        and(
          eq(lists.questId, questId),
          isNotNull(lists.pinnedPosition),
          listOpenTo(user),
        ),
      )
      .orderBy(asc(lists.pinnedPosition), asc(lists.position));
    return rows.map(({ id, row }) => ({ id: LIST_ID.parse(id), row }));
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
    pinned: readonly ListPin[],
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
        .select({ id: lists.id, row: lists.pinnedRow })
        .from(lists)
        .where(and(eq(lists.questId, questId), isNotNull(lists.pinnedPosition)))
        .orderBy(asc(lists.pinnedPosition), asc(lists.position));
      return await change(
        tx,
        rows.map(({ id, row }) => ({ id: LIST_ID.parse(id), row })),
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
    if (pins.some(({ id }) => id === listId) === pinned) {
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
    await tx.update(lists).set({ pinnedPosition, pinnedRow: null }).where(here);
    return "saved";
  });
}

// Places a pinned list at an edge of the target, or, without an edge,
// reorders it before the target (last when the target is omitted).
function placePinnedList(
  user: UserId,
  questId: QuestId,
  {
    listId,
    target,
    edge,
  }: {
    readonly listId: ListId;
    readonly target?: ListId | undefined;
    readonly edge?: PinEdge | undefined;
  },
): Promise<"saved" | "unchanged" | "missing"> {
  return changePins("placePinnedList", user, questId, async (tx, pins) => {
    const ids = new Set(pins.map(({ id }) => id));
    if (!ids.has(listId) || (target !== undefined && !ids.has(target))) {
      return "missing";
    }
    const arranged = withPinChange(pins, {
      kind: "move",
      id: listId,
      target,
      edge,
    });
    if (arranged === pins) {
      return "unchanged";
    }
    const positions = sql.join(
      arranged.map(
        ({ id }, position) => sql`when ${id}::uuid then ${position}::integer`,
      ),
      sql` `,
    );
    const rows = sql.join(
      arranged.map(({ id, row }) => sql`when ${id}::uuid then ${row}::integer`),
      sql` `,
    );
    await tx
      .update(lists)
      .set({
        pinnedPosition: sql`case ${lists.id} ${positions} end`,
        pinnedRow: sql`case ${lists.id} ${rows} end`,
      })
      .where(and(eq(lists.questId, questId), isNotNull(lists.pinnedPosition)));
    return "saved";
  });
}

export { arrivingListPlacement, pinList, placePinnedList, readListPins };
