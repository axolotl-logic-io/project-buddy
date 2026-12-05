// Home's destinations for a recurring task, in quest and list order.
import { and, desc, eq, sql } from "drizzle-orm";
import {
  eventOwnedBy,
  listItemOpenTo,
  listOpenTo,
  questOpenTo,
} from "@/accounts/owner-scope.ts";
import { getDb } from "@/db/client.ts";
import { events } from "@/db/tables/events.ts";
import { listItems, lists } from "@/db/tables/lists.ts";
import { quests } from "@/db/tables/quests.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import { QUEST_ID, type QuestId, type UserId } from "@/ids.ts";
import { LIST_ID, type ListId, STARTING_TASKS_NAME } from "@/lists/list.ts";
import { keepQuestsRead } from "@/quests/quest-reads.ts";
import type { Cadence } from "./streaks.ts";

interface StreakTaskList {
  readonly questId: QuestId;
  readonly questName: string;
  readonly id: ListId;
  readonly name: string;
}

interface StreakTaskLists {
  readonly choices: readonly StreakTaskList[];
  readonly defaults: Readonly<Partial<Record<Cadence, ListId>>>;
}

// All task lists in Active quests open to the user and each cadence's
// default. The adding event identifies who added a task, including in
// shared quests. A task that moved counts toward its current list.
async function readStreakTaskLists(user: UserId): Promise<StreakTaskLists> {
  "use cache";
  await keepQuestsRead(user);
  return await withAppErrors("readStreakTaskLists", async () => {
    const db = getDb();
    const rows = await db
      .select({
        questId: quests.id,
        questName: quests.name,
        id: lists.id,
        name: lists.name,
        life: quests.life,
        owner: quests.userId,
      })
      .from(lists)
      .innerJoin(quests, eq(quests.id, lists.questId))
      .where(
        and(
          eq(lists.type, "task"),
          eq(quests.status, "active"),
          questOpenTo(user),
          listOpenTo(user),
        ),
      )
      .orderBy(quests.createdAt, quests.id, lists.position);
    const choices = rows.map(({ questId, questName, id, name }) => ({
      questId: QUEST_ID.parse(questId),
      questName,
      id: LIST_ID.parse(id),
      name,
    }));
    if (choices.length === 0) {
      return { choices, defaults: {} };
    }
    const latest = await db
      .selectDistinctOn([listItems.cadence], {
        cadence: listItems.cadence,
        id: listItems.listId,
      })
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
      .where(and(eq(listItems.recurring, true), listItemOpenTo(user)))
      .orderBy(listItems.cadence, desc(events.recordedAt), desc(listItems.id));
    const life = rows.find(
      ({ life: ownLife, owner, name }) =>
        ownLife && owner === user && name === STARTING_TASKS_NAME,
    );
    const fallback = choices.find(({ id }) => id === life?.id) ?? choices[0];
    const defaults: Partial<Record<Cadence, ListId>> = {};
    if (fallback !== undefined) {
      defaults.daily = fallback.id;
      defaults.weekly = fallback.id;
      defaults.monthly = fallback.id;
    }
    const offered = new Set(choices.map(({ id }) => id));
    for (const { cadence, id } of latest) {
      const listId = LIST_ID.parse(id);
      if (offered.has(listId)) {
        defaults[cadence] = listId;
      }
    }
    return { choices, defaults };
  });
}

export type { StreakTaskList, StreakTaskLists };
export { readStreakTaskLists };
