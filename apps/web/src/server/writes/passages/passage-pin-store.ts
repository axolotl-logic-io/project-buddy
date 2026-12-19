// Which lists a quest pins and how they are arranged on its Overview.
import { and, asc, desc, eq, isNotNull, max, sql } from "drizzle-orm";
import { lockAccountForWrite } from "@/server/infrastructure/db/account-write-lock.ts";
import {
  inTransaction,
  type Transaction,
} from "@/server/infrastructure/db/client.ts";
import { lockPassageGrimoires } from "@/server/infrastructure/db/grimoire-write-lock.ts";
import { expireReads } from "@/server/infrastructure/db/read-cache.ts";
import { passages } from "@/server/infrastructure/db/tables/passages.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import type { GrimoireId, UserId } from "@/shared/domain/ids.ts";
import {
  PASSAGE_ID,
  type PassageId,
} from "@/shared/domain/passages/passage.ts";
import {
  type PassagePin,
  type PinEdge,
  withPinChange,
} from "@/shared/domain/passages/passage-pin-layout.ts";

// The next list position in a locked quest. Its first list starts pinned.
async function arrivingPassagePlacement(
  tx: Transaction,
  questId: GrimoireId,
): Promise<{ readonly position: number; readonly pinnedPosition: 0 | null }> {
  const [last] = await tx
    .select({ position: passages.position })
    .from(passages)
    .where(eq(passages.questId, questId))
    .orderBy(desc(passages.position))
    .limit(1);
  if (last === undefined) {
    return { position: 0, pinnedPosition: 0 };
  }
  return { position: last.position + 1, pinnedPosition: null };
}

// Runs change on the quest's pinned lists, in order, once the quest is
// locked against other pin changes, and expires the quest's reads when it
// changed them. "missing" when the quest isn't open to user.
async function changePins(
  name: string,
  user: UserId,
  questId: GrimoireId,
  change: (
    tx: Transaction,
    pinned: readonly PassagePin[],
  ) => Promise<"saved" | "unchanged" | "missing">,
): Promise<"saved" | "unchanged" | "missing"> {
  const outcome = await withAppErrors(name, () =>
    inTransaction(async (tx) => {
      if (!(await lockAccountForWrite(tx, user))) {
        return "missing";
      }
      const locked = await lockPassageGrimoires(tx, user, [questId]);
      if (locked.length === 0) {
        return "missing";
      }
      const rows = await tx
        .select({ id: passages.id, row: passages.pinnedRow })
        .from(passages)
        .where(
          and(
            eq(passages.questId, questId),
            isNotNull(passages.pinnedPosition),
          ),
        )
        .orderBy(asc(passages.pinnedPosition), asc(passages.position));
      return await change(
        tx,
        rows.map(({ id, row }) => ({ id: PASSAGE_ID.parse(id), row })),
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
function pinPassage(
  user: UserId,
  questId: GrimoireId,
  listId: PassageId,
  pinned: boolean,
): Promise<"saved" | "unchanged" | "missing"> {
  return changePins("pinList", user, questId, async (tx, pins) => {
    const here = and(eq(passages.questId, questId), eq(passages.id, listId));
    const [list] = await tx
      .select({ id: passages.id })
      .from(passages)
      .where(here);
    if (list === undefined) {
      return "missing";
    }
    if (pins.some(({ id }) => id === listId) === pinned) {
      return "unchanged";
    }
    let pinnedPosition: number | null = null;
    if (pinned) {
      const [last] = await tx
        .select({ place: max(passages.pinnedPosition) })
        .from(passages)
        .where(eq(passages.questId, questId));
      pinnedPosition = (last?.place ?? -1) + 1;
    }
    await tx
      .update(passages)
      .set({ pinnedPosition, pinnedRow: null })
      .where(here);
    return "saved";
  });
}

// Places a pinned list at an edge of the target, or, without an edge,
// reorders it before the target (last when the target is omitted).
function placePinnedPassage(
  user: UserId,
  questId: GrimoireId,
  {
    listId,
    target,
    edge,
  }: {
    readonly listId: PassageId;
    readonly target?: PassageId | undefined;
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
      .update(passages)
      .set({
        pinnedPosition: sql`case ${passages.id} ${positions} end`,
        pinnedRow: sql`case ${passages.id} ${rows} end`,
      })
      .where(
        and(eq(passages.questId, questId), isNotNull(passages.pinnedPosition)),
      );
    return "saved";
  });
}

export { arrivingPassagePlacement, pinPassage, placePinnedPassage };
