// The reads of which lists a quest pins, in their pinned order.
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { keepGrimoireRead } from "@/server/infrastructure/db/grimoire-read-cache.ts";
import { passageOpenTo } from "@/server/infrastructure/db/owner-scope.ts";
import { passages } from "@/server/infrastructure/db/tables/passages.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import type { GrimoireId, UserId } from "@/shared/domain/ids.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import type { PassagePin } from "@/shared/domain/passages/passage-pin-layout.ts";

// The quest's pinned lists, in their pinned order.
async function readPassagePins(
  user: UserId,
  questId: GrimoireId,
): Promise<PassagePin[]> {
  "use cache";
  keepGrimoireRead(user, questId);
  return await withAppErrors("readListPins", async () => {
    const rows = await getDb()
      .select({ id: passages.id, row: passages.pinnedRow })
      .from(passages)
      .where(
        and(
          eq(passages.questId, questId),
          isNotNull(passages.pinnedPosition),
          passageOpenTo(user),
        ),
      )
      .orderBy(asc(passages.pinnedPosition), asc(passages.position));
    return rows.map(({ id, row }) => ({ id: PASSAGE_ID.parse(id), row }));
  });
}

export { readPassagePins };
