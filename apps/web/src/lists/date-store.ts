// The reads of dates (src/lists/dates.ts) that need their quest's today:
// one quest's today, which its Dates lists show each date against, Home's
// Coming Up, every date of today or later in the Active quests open to the
// user, and the Dates lists Coming Up can add to. Dates are written as list
// items (src/lists/list-item-store.ts).

import { and, asc, desc, eq, gte, isNotNull, type SQL, sql } from "drizzle-orm";
import {
  eventOwnedBy,
  listItemOpenTo,
  listOpenTo,
  questOpenTo,
} from "@/accounts/owner-scope.ts";
import { getDb } from "@/db/client.ts";
import { databaseInstant } from "@/db/database-clock.ts";
import { events } from "@/db/tables/events.ts";
import { listItems, lists } from "@/db/tables/lists.ts";
import { quests } from "@/db/tables/quests.ts";
import { users } from "@/db/tables/users.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import { parseQuestId, QUEST_ID, type QuestId, type UserId } from "@/ids.ts";
import { LIST_ID, type ListId, STARTING_DATES_NAME } from "@/lists/list.ts";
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

// A Dates list Home's Coming Up can add to, with its quest's today, which a
// new date starts on.
interface DateList {
  readonly questId: QuestId;
  readonly questName: string;
  readonly id: ListId;
  readonly name: string;
  readonly today: LocalDate;
}

// The Dates lists Coming Up can add to, and the one its menu starts on.
interface DateLists {
  readonly choices: readonly DateList[];
  readonly defaultList: ListId | undefined;
}

// Every Dates list in the Active quests open to the user, quests oldest
// first and each quest's lists in order. The menu starts on the list of the
// newest date the user added, if it is offered, then on their Life's Dates
// list, then on the first. A date that moved counts toward its current
// list.
async function readDateLists(user: UserId, now?: Date): Promise<DateLists> {
  "use cache";
  await keepQuestsReadToday(user);
  return await withAppErrors("readDateLists", async () => {
    const db = getDb();
    const rows = await db
      .select({
        questId: quests.id,
        questName: quests.name,
        id: lists.id,
        name: lists.name,
        today: sql<string>`${ownerToday(now)}::text`,
        life: quests.life,
        owner: quests.userId,
      })
      .from(lists)
      .innerJoin(quests, eq(quests.id, lists.questId))
      .innerJoin(users, eq(users.id, quests.userId))
      .where(
        and(
          eq(lists.type, "date"),
          eq(quests.status, "active"),
          questOpenTo(user),
          listOpenTo(user),
        ),
      )
      .orderBy(quests.createdAt, quests.id, lists.position);
    const choices = rows.map(({ questId, questName, id, name, today }) => ({
      questId: QUEST_ID.parse(questId),
      questName,
      id: LIST_ID.parse(id),
      name,
      today,
    }));
    if (choices.length === 0) {
      return { choices, defaultList: undefined };
    }
    const [latest] = await db
      .select({ listId: listItems.listId })
      .from(listItems)
      .innerJoin(
        events,
        and(
          eq(events.source, sql`${listItems.id}::text`),
          eq(events.questId, listItems.questId),
          eq(events.event, "adding"),
          eventOwnedBy(user),
        ),
      )
      .where(and(isNotNull(listItems.day), listItemOpenTo(user)))
      .orderBy(desc(events.recordedAt), desc(listItems.id))
      .limit(1);
    const offered = choices.find(({ id }) => id === latest?.listId);
    if (offered !== undefined) {
      return { choices, defaultList: offered.id };
    }
    const life = rows.find(
      ({ life: ownLife, owner, name }) =>
        ownLife && owner === user && name === STARTING_DATES_NAME,
    );
    const fallback = choices.find(({ id }) => id === life?.id) ?? choices[0];
    return { choices, defaultList: fallback?.id };
  });
}

export type { ComingDate, DateList, DateLists };
export { readComingUp, readDateLists, readQuestToday };
