import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { databaseInstant } from "@/server/infrastructure/db/database-clock.ts";
import { keepGrimoiresReadToday } from "@/server/infrastructure/db/grimoire-read-cache.ts";
import { dateInTimeZone } from "@/server/infrastructure/db/grimoire-today.ts";
import { grimoireOpenTo } from "@/server/infrastructure/db/owner-scope.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import { passages } from "@/server/infrastructure/db/tables/passages.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import {
  SHARING_COLUMNS,
  sharingOf,
} from "@/server/reads/grimoires/grimoire-sharing.ts";
import { toPassage } from "@/server/reads/passages/passage-reads.ts";
import type { MoveGrimoire } from "@/shared/contracts/passages/move-choices.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import {
  type GrimoireId,
  parseGrimoireId,
  type UserId,
} from "@/shared/domain/ids.ts";
import { SPELL_PASSAGE_KIND } from "@/shared/domain/passages/passage.ts";

async function readMoveGrimoires(
  user: UserId,
  current: GrimoireId,
): Promise<MoveGrimoire[]> {
  "use cache";
  await keepGrimoiresReadToday(user);
  const rows = await getDb()
    .select({
      id: quests.id,
      name: quests.name,
      active: sql<boolean>`${quests.status} = 'active'`,
      nextTaskNumber: quests.nextTaskNumber,
      today: sql<string>`${dateInTimeZone(databaseInstant(), sql`${users.timeZone}`)}::text`,
      list: passages,
      ...SHARING_COLUMNS,
    })
    .from(quests)
    .innerJoin(users, eq(quests.userId, users.id))
    .leftJoin(
      passages,
      and(
        eq(passages.questId, quests.id),
        inArray(passages.type, SPELL_PASSAGE_KIND.options),
      ),
    )
    .where(
      and(
        grimoireOpenTo(user),
        or(eq(quests.status, "active"), eq(quests.id, current)),
      ),
    )
    .orderBy(desc(quests.createdAt), asc(quests.id), asc(passages.position));
  const grouped = new Map<GrimoireId, MoveGrimoire & { passages: Passage[] }>();
  for (const row of rows) {
    const { id, list, active, today, name, nextTaskNumber } = row;
    const questId = parseGrimoireId(id);
    if (questId !== undefined) {
      const choice = grouped.get(questId) ?? {
        active,
        today,
        name,
        nextTaskNumber,
        sharing: sharingOf(user, row),
        id: questId,
        passages: [],
      };
      if (list !== null) {
        choice.passages.push(toPassage(list));
      }
      grouped.set(questId, choice);
    }
  }
  return [...grouped.values()];
}

export { readMoveGrimoires };
