import { and, asc, inArray } from "drizzle-orm";
import type { Transaction } from "@/server/infrastructure/db/client.ts";
import { grimoireOpenTo } from "@/server/infrastructure/db/owner-scope.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import type { GrimoireId, UserId } from "@/shared/domain/ids.ts";

type GrimoireRow = Pick<typeof quests.$inferSelect, "id" | "status">;

// Locks the quests open to the acting user in id order before reading or
// changing their contents, re-checking membership once the locks are held.
async function lockPassageGrimoires(
  tx: Transaction,
  user: UserId,
  ids: readonly GrimoireId[],
): Promise<GrimoireRow[]> {
  const locked = await tx
    .select({
      id: quests.id,
      status: quests.status,
    })
    .from(quests)
    .where(and(inArray(quests.id, [...ids]), grimoireOpenTo(user)))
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
        grimoireOpenTo(user),
      ),
    );
  const allowed = new Set(open.map(({ id }) => id));
  return locked.filter(({ id }) => allowed.has(id));
}

export { lockPassageGrimoires };
