import { and, asc, eq, inArray, max, sql } from "drizzle-orm";
import {
  inTransaction,
  type Transaction,
} from "@/server/infrastructure/db/client.ts";
import { lockPassageGrimoires } from "@/server/infrastructure/db/grimoire-write-lock.ts";
import { grimoireOpenTo } from "@/server/infrastructure/db/owner-scope.ts";
import { expireReads } from "@/server/infrastructure/db/read-cache.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import { libraryPins } from "@/server/infrastructure/db/tables/library-pins.ts";
import { passages } from "@/server/infrastructure/db/tables/passages.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import type { PinResult } from "@/shared/contracts/pins.ts";
import {
  GRIMOIRE_ID,
  type GrimoireId,
  type UserId,
} from "@/shared/domain/ids.ts";
import type { PassageId } from "@/shared/domain/passages/passage.ts";
import {
  type PinEdge,
  withPinChange,
} from "@/shared/domain/passages/passage-pin-layout.ts";

interface LibraryPinPlacement {
  readonly questId: GrimoireId;
  readonly target?: GrimoireId | undefined;
  readonly edge?: PinEdge | undefined;
}

type PinWrite = "missing" | "unchanged" | readonly GrimoireId[];

// Appends a pin under the same account lock used by Life creation.
async function appendLibraryPin(
  tx: Transaction,
  user: UserId,
  questId: GrimoireId,
): Promise<void> {
  const [last] = await tx
    .select({ position: max(libraryPins.position) })
    .from(libraryPins)
    .where(eq(libraryPins.userId, user));
  await tx.insert(libraryPins).values({
    userId: user,
    questId,
    position: (last?.position ?? -1) + 1,
  });
}

async function movePin(
  tx: Transaction,
  user: UserId,
  { questId, target, edge }: LibraryPinPlacement,
): Promise<PinWrite> {
  const all = await tx
    .select()
    .from(libraryPins)
    .where(eq(libraryPins.userId, user))
    .orderBy(asc(libraryPins.position));
  const visible = await tx
    .select({ id: quests.id })
    .from(quests)
    .where(
      and(
        grimoireOpenTo(user),
        eq(quests.status, "active"),
        inArray(
          quests.id,
          all.map(({ questId: id }) => id),
        ),
      ),
    );
  const open = new Set(visible.map(({ id }) => id));
  const slots = all.filter(({ questId: id }) => open.has(id));
  if (!open.has(questId) || (target !== undefined && !open.has(target))) {
    return "missing";
  }
  const pins = slots.map(({ questId: id, row }) => ({
    id: GRIMOIRE_ID.parse(id),
    row,
  }));
  const arranged = withPinChange(pins, {
    kind: "move",
    id: questId,
    target,
    edge,
  });
  if (arranged === pins) {
    return "unchanged";
  }

  // Keep hidden pins in their slots. An edge move creates new row numbers
  // that stay distinct from rows a hidden pin can bring back.
  let firstRow = 0;
  if (edge !== undefined) {
    for (const pin of all) {
      if (!open.has(pin.questId) && pin.row !== null) {
        firstRow = Math.max(firstRow, pin.row + 1);
      }
    }
  }
  const changes = arranged.flatMap(({ id, row }, index) => {
    const slot = slots[index];
    if (slot === undefined) {
      return [];
    }
    let nextRow = row;
    if (row !== null) {
      nextRow = row + firstRow;
    }
    if (slot.questId === id && slot.row === nextRow) {
      return [];
    }
    return [{ id, position: slot.position, row: nextRow }];
  });
  if (changes.length === 0) {
    return "unchanged";
  }
  const ids = changes.map(({ id }) => id);
  const positions = sql.join(
    changes.map(
      ({ id, position }) => sql`when ${id}::uuid then ${position}::integer`,
    ),
    sql` `,
  );
  const rows = sql.join(
    changes.map(({ id, row }) => sql`when ${id}::uuid then ${row}::integer`),
    sql` `,
  );
  await tx
    .update(libraryPins)
    .set({
      position: sql`case ${libraryPins.questId} ${positions} end`,
      row: sql`case ${libraryPins.questId} ${rows} end`,
    })
    .where(
      and(eq(libraryPins.userId, user), inArray(libraryPins.questId, ids)),
    );
  return ids;
}

// Account locking serializes changes to the order. Quest locking keeps
// membership, status and passage moves stable while validating a write.
async function changeLibraryPin(
  user: UserId,
  ids: readonly GrimoireId[],
  write: (tx: Transaction) => Promise<PinWrite>,
): Promise<PinResult> {
  const outcome = await withAppErrors("changeLibraryPin", () =>
    inTransaction(async (tx): Promise<PinWrite> => {
      const [account] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, user))
        .for("no key update");
      if (account === undefined) {
        return "missing";
      }
      const locked = await lockPassageGrimoires(tx, user, ids);
      if (
        locked.length !== ids.length ||
        locked.some(({ status }) => status !== "active")
      ) {
        return "missing";
      }
      return await write(tx);
    }),
  );
  if (typeof outcome === "string") {
    return outcome;
  }
  expireReads({ accounts: [user], quests: outcome });
  return "saved";
}

function pinLibraryGrimoire(
  user: UserId,
  questId: GrimoireId,
  pinned: boolean,
): Promise<PinResult> {
  return changeLibraryPin(user, [questId], async (tx) => {
    const here = and(
      eq(libraryPins.userId, user),
      eq(libraryPins.questId, questId),
    );
    const [pin] = await tx
      .select({ id: libraryPins.questId })
      .from(libraryPins)
      .where(here);
    if ((pin !== undefined) === pinned) {
      return "unchanged";
    }
    if (pinned) {
      await appendLibraryPin(tx, user, questId);
    } else {
      await tx.delete(libraryPins).where(here);
    }
    return [questId];
  });
}

// Without an edge, places the pin before its target, or last if omitted.
function placeLibraryPin(
  user: UserId,
  placement: LibraryPinPlacement,
): Promise<PinResult> {
  const { questId, target, edge } = placement;
  if (edge !== undefined && target === undefined) {
    return Promise.resolve("missing");
  }
  const ids = [questId];
  if (target !== undefined && target !== questId) {
    ids.push(target);
  }
  return changeLibraryPin(user, ids, (tx) => movePin(tx, user, placement));
}

// Saves an ordered selection of passages, or follows the grimoire's pins
// when passed null. A selection containing a missing passage changes nothing.
function setLibraryPinPassages(
  user: UserId,
  questId: GrimoireId,
  listIds: readonly PassageId[] | null,
): Promise<PinResult> {
  return changeLibraryPin(user, [questId], async (tx) => {
    const here = and(
      eq(libraryPins.userId, user),
      eq(libraryPins.questId, questId),
    );
    const [pin] = await tx
      .select({ shownPassageIds: libraryPins.shownPassageIds })
      .from(libraryPins)
      .where(here);
    if (pin === undefined) {
      return "missing";
    }
    let checked: PassageId[] | null = null;
    if (listIds !== null) {
      checked = [...new Set(listIds)];
      const found = await tx
        .select({ id: passages.id })
        .from(passages)
        .where(
          and(eq(passages.questId, questId), inArray(passages.id, checked)),
        );
      if (found.length !== checked.length) {
        return "missing";
      }
      if (
        pin.shownPassageIds?.length === checked.length &&
        checked.every((id, index) => id === pin.shownPassageIds?.[index])
      ) {
        return "unchanged";
      }
    } else if (pin.shownPassageIds === null) {
      return "unchanged";
    }
    await tx.update(libraryPins).set({ shownPassageIds: checked }).where(here);
    return [questId];
  });
}

export type { LibraryPinPlacement };
export { pinLibraryGrimoire, placeLibraryPin, setLibraryPinPassages };
