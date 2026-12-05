// The reads of dates (src/lists/dates.ts) that need their quest's today:
// one quest's today, which its Dates lists show each date against, and
// Home's Coming Up, every date of today or later in the Active quests open
// to the user. Dates are written as list items (src/lists/
// list-item-store.ts).

import { and, asc, eq, gte, type SQL, sql } from "drizzle-orm";
import {
  listItemOpenTo,
  listOpenTo,
  questOpenTo,
} from "@/accounts/owner-scope.ts";
import { getDb } from "@/db/client.ts";
import { databaseInstant } from "@/db/database-clock.ts";
import { listItems, lists } from "@/db/tables/lists.ts";
import { quests } from "@/db/tables/quests.ts";
import { users } from "@/db/tables/users.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import { parseQuestId, type QuestId, type UserId } from "@/ids.ts";
import { LIST_ID, type ListId } from "@/lists/list.ts";
import { LIST_ITEM_ID, type ListItemId } from "@/lists/list-item.ts";
import {
  keepQuestReadToday,
  keepQuestsReadToday,
} from "@/quests/quest-reads.ts";
import type { LocalDate } from "@/streaks/streaks.ts";

// Today in the time zone of the owner of the quest a row reads.
function ownerToday(now: Date | undefined): SQL<string> {
  return sql<string>`(${databaseInstant(now)} at time zone ${users.timeZone})::date`;
}

// A date on Home: its text and day, its quest's today, and the quest it
// is in, which it links to.
interface ComingDate {
  readonly id: ListItemId;
  readonly listId: ListId;
  readonly text: string;
  readonly day: LocalDate;
  readonly today: LocalDate;
  readonly quest: { readonly id: QuestId; readonly name: string };
}

// The quest's today, in its owner's time zone, or undefined when the quest
// isn't open to the user.
async function readQuestToday(
  user: UserId,
  questId: QuestId,
  now?: Date,
): Promise<LocalDate | undefined> {
  "use cache";
  await keepQuestReadToday(user, questId);
  return await withAppErrors("readQuestToday", async () => {
    const [quest] = await getDb()
      .select({ today: sql<string>`${ownerToday(now)}::text` })
      .from(quests)
      .innerJoin(users, eq(users.id, quests.userId))
      .where(and(eq(quests.id, questId), questOpenTo(user)));
    return quest?.today;
  });
}

// Every date of today or later in the Active quests open to the user, in
// day order, then by quest, list and place in it. Past dates are left out.
async function readComingUp(
  user: UserId,
  now?: Date,
): Promise<readonly ComingDate[]> {
  "use cache";
  await keepQuestsReadToday(user);
  return await withAppErrors("readComingUp", async () => {
    const rows = await getDb()
      .select({
        questId: quests.id,
        questName: quests.name,
        id: listItems.id,
        listId: listItems.listId,
        text: listItems.text,
        day: listItems.day,
        today: sql<string>`${ownerToday(now)}::text`,
      })
      .from(listItems)
      .innerJoin(lists, eq(lists.id, listItems.listId))
      .innerJoin(quests, eq(quests.id, listItems.questId))
      .innerJoin(users, eq(users.id, quests.userId))
      .where(
        and(
          questOpenTo(user),
          listOpenTo(user),
          listItemOpenTo(user),
          eq(quests.status, "active"),
          eq(lists.type, "date"),
          gte(listItems.day, ownerToday(now)),
        ),
      )
      .orderBy(
        asc(listItems.day),
        asc(quests.createdAt),
        asc(quests.id),
        lists.position,
        listItems.position,
        listItems.id,
      );
    return rows.flatMap(({ questId, questName, id, listId, day, ...date }) => {
      const parsed = parseQuestId(questId);
      if (parsed === undefined || day === null) {
        return [];
      }
      return [
        {
          ...date,
          id: LIST_ITEM_ID.parse(id),
          listId: LIST_ID.parse(listId),
          day,
          quest: { id: parsed, name: questName },
        },
      ];
    });
  });
}

export type { ComingDate };
export { readComingUp, readQuestToday };
