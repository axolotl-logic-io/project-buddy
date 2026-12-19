// Home's destinations for a recurring task, in grimoire and passage order.
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { keepGrimoiresRead } from "@/server/infrastructure/db/grimoire-read-cache.ts";
import {
  eventOwnedBy,
  grimoireOpenTo,
  passageOpenTo,
  spellOpenTo,
} from "@/server/infrastructure/db/owner-scope.ts";
import { events } from "@/server/infrastructure/db/tables/events.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import {
  passages,
  spells,
} from "@/server/infrastructure/db/tables/passages.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import type { StreakTaskPassages } from "@/shared/contracts/streaks/streak-task-passages.ts";
import { GRIMOIRE_ID, type UserId } from "@/shared/domain/ids.ts";
import {
  PASSAGE_ID,
  type PassageId,
  STARTING_TASKS_NAME,
} from "@/shared/domain/passages/passage.ts";
import type { Cadence } from "@/shared/domain/streaks/streaks.ts";

// All task lists in Active quests open to the user and each cadence's
// default. The adding event identifies who added a task, including in
// shared quests. A task that moved counts toward its current list.
async function readStreakTaskPassages(
  user: UserId,
): Promise<StreakTaskPassages> {
  "use cache";
  await keepGrimoiresRead(user);
  return await withAppErrors("readStreakTaskLists", async () => {
    const db = getDb();
    const rows = await db
      .select({
        questId: quests.id,
        grimoireName: quests.name,
        id: passages.id,
        name: passages.name,
        life: quests.life,
        owner: quests.userId,
      })
      .from(passages)
      .innerJoin(quests, eq(quests.id, passages.questId))
      .where(
        and(
          eq(passages.type, "task"),
          eq(quests.status, "active"),
          grimoireOpenTo(user),
          passageOpenTo(user),
        ),
      )
      .orderBy(quests.createdAt, quests.id, passages.position);
    const choices = rows.map(({ questId, grimoireName, id, name }) => ({
      questId: GRIMOIRE_ID.parse(questId),
      grimoireName,
      id: PASSAGE_ID.parse(id),
      name,
    }));
    if (choices.length === 0) {
      return { choices, defaults: {} };
    }
    const latest = await db
      .selectDistinctOn([spells.cadence], {
        cadence: spells.cadence,
        id: spells.listId,
      })
      .from(spells)
      .innerJoin(
        events,
        and(
          eq(events.source, sql`${spells.id}::text`),
          eq(events.questId, spells.questId),
          eq(events.event, "adding"),
          eventOwnedBy(user),
        ),
      )
      .where(and(eq(spells.recurring, true), spellOpenTo(user)))
      .orderBy(spells.cadence, desc(events.recordedAt), desc(spells.id));
    // Existing Life passages can still have the original default name.
    const life = rows.find(
      ({ life: ownLife, owner, name }) =>
        ownLife &&
        owner === user &&
        (name === STARTING_TASKS_NAME || name === "Spells"),
    );
    const fallback = choices.find(({ id }) => id === life?.id) ?? choices[0];
    const defaults: Partial<Record<Cadence, PassageId>> = {};
    if (fallback !== undefined) {
      defaults.daily = fallback.id;
      defaults.weekly = fallback.id;
      defaults.monthly = fallback.id;
    }
    const offered = new Set(choices.map(({ id }) => id));
    for (const { cadence, id } of latest) {
      const listId = PASSAGE_ID.parse(id);
      if (offered.has(listId)) {
        defaults[cadence] = listId;
      }
    }
    return { choices, defaults };
  });
}

export { readStreakTaskPassages };
