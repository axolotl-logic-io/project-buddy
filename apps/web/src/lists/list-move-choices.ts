import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { questOpenTo } from "@/accounts/owner-scope.ts";
import { getDb } from "@/db/client.ts";
import { databaseInstant } from "@/db/database-clock.ts";
import { lists } from "@/db/tables/lists.ts";
import { quests } from "@/db/tables/quests.ts";
import { users } from "@/db/tables/users.ts";
import { parseQuestId, type QuestId, type UserId } from "@/ids.ts";
import type { QuestSharing } from "@/quests/membership.ts";
import { keepQuestsReadToday } from "@/quests/quest-reads.ts";
import { SHARING_COLUMNS, sharingOf } from "@/quests/quest-sharing.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { ITEM_LIST_TYPE } from "./list.ts";
import { type List, toList } from "./list-store.ts";
import { dateInTimeZone } from "./quest-today.ts";

interface MoveQuest {
  readonly id: QuestId;
  readonly name: string;
  readonly active: boolean;
  readonly sharing: QuestSharing;
  readonly nextTaskNumber: number;
  readonly today: LocalDate;
  readonly lists: readonly List[];
}

interface MoveList {
  readonly quest: MoveQuest;
  readonly list: List;
}

async function readMoveQuests(
  user: UserId,
  current: QuestId,
): Promise<MoveQuest[]> {
  "use cache";
  await keepQuestsReadToday(user);
  const rows = await getDb()
    .select({
      id: quests.id,
      name: quests.name,
      active: sql<boolean>`${quests.status} = 'active'`,
      nextTaskNumber: quests.nextTaskNumber,
      today: sql<string>`${dateInTimeZone(databaseInstant(), sql`${users.timeZone}`)}::text`,
      list: lists,
      ...SHARING_COLUMNS,
    })
    .from(quests)
    .innerJoin(users, eq(quests.userId, users.id))
    .leftJoin(
      lists,
      and(
        eq(lists.questId, quests.id),
        inArray(lists.type, ITEM_LIST_TYPE.options),
      ),
    )
    .where(
      and(
        questOpenTo(user),
        or(eq(quests.status, "active"), eq(quests.id, current)),
      ),
    )
    .orderBy(desc(quests.createdAt), asc(quests.id), asc(lists.position));
  const grouped = new Map<QuestId, MoveQuest & { lists: List[] }>();
  for (const row of rows) {
    const { id, list, active, today, name, nextTaskNumber } = row;
    const questId = parseQuestId(id);
    if (questId !== undefined) {
      const choice = grouped.get(questId) ?? {
        active,
        today,
        name,
        nextTaskNumber,
        sharing: sharingOf(user, row),
        id: questId,
        lists: [],
      };
      if (list !== null) {
        choice.lists.push(toList(list));
      }
      grouped.set(questId, choice);
    }
  }
  return [...grouped.values()];
}

export type { MoveList, MoveQuest };
export { readMoveQuests };
