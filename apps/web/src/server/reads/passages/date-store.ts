// The reads of dates (src/shared/domain/passages/dates.ts) that need their quest's today:
// one quest's today, which its Dates lists show each date against, Home's
// Coming Up, every date of today or later in the Active quests open to the
// user, and the Dates lists Coming Up can add to. Dates are written as list
// items (src/server/writes/passages/spell-store.ts).

import { and, asc, desc, eq, gte, isNotNull, type SQL, sql } from "drizzle-orm";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { databaseInstant } from "@/server/infrastructure/db/database-clock.ts";
import {
  keepGrimoireReadToday,
  keepGrimoiresReadToday,
} from "@/server/infrastructure/db/grimoire-read-cache.ts";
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
import { users } from "@/server/infrastructure/db/tables/users.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import type {
  ComingDate,
  PropheciesPassages,
} from "@/shared/contracts/passages/dates.ts";
import {
  GRIMOIRE_ID,
  type GrimoireId,
  parseGrimoireId,
  type UserId,
} from "@/shared/domain/ids.ts";
import {
  PASSAGE_ID,
  STARTING_DATES_NAME,
} from "@/shared/domain/passages/passage.ts";
import { SPELL_ID } from "@/shared/domain/passages/spell.ts";
import type { LocalDate } from "@/shared/domain/streaks/streaks.ts";

// Today in the time zone of the owner of the quest a row reads.
function ownerToday(now: Date | undefined): SQL<string> {
  return sql<string>`(${databaseInstant(now)} at time zone ${users.timeZone})::date`;
}

// The quest's today, in its owner's time zone, or undefined when the quest
// isn't open to the user.
async function readGrimoireToday(
  user: UserId,
  questId: GrimoireId,
  now?: Date,
): Promise<LocalDate | undefined> {
  "use cache";
  await keepGrimoireReadToday(user, questId);
  return await withAppErrors("readQuestToday", async () => {
    const [quest] = await getDb()
      .select({ today: sql<string>`${ownerToday(now)}::text` })
      .from(quests)
      .innerJoin(users, eq(users.id, quests.userId))
      .where(and(eq(quests.id, questId), grimoireOpenTo(user)));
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
  await keepGrimoiresReadToday(user);
  return await withAppErrors("readComingUp", async () => {
    const rows = await getDb()
      .select({
        questId: quests.id,
        grimoireName: quests.name,
        id: spells.id,
        listId: spells.listId,
        text: spells.text,
        day: spells.day,
        today: sql<string>`${ownerToday(now)}::text`,
      })
      .from(spells)
      .innerJoin(passages, eq(passages.id, spells.listId))
      .innerJoin(quests, eq(quests.id, spells.questId))
      .innerJoin(users, eq(users.id, quests.userId))
      .where(
        and(
          grimoireOpenTo(user),
          passageOpenTo(user),
          spellOpenTo(user),
          eq(quests.status, "active"),
          eq(passages.type, "date"),
          gte(spells.day, ownerToday(now)),
        ),
      )
      .orderBy(
        asc(spells.day),
        asc(quests.createdAt),
        asc(quests.id),
        passages.position,
        spells.position,
        spells.id,
      );
    return rows.flatMap(
      ({ questId, grimoireName, id, listId, day, ...date }) => {
        const parsed = parseGrimoireId(questId);
        if (parsed === undefined || day === null) {
          return [];
        }
        return [
          {
            ...date,
            id: SPELL_ID.parse(id),
            listId: PASSAGE_ID.parse(listId),
            day,
            quest: { id: parsed, name: grimoireName },
          },
        ];
      },
    );
  });
}

// Every Dates list in the Active quests open to the user, quests oldest
// first and each quest's lists in order. The menu starts on the list of the
// newest date the user added, if it is offered, then on their Life's Dates
// list, then on the first. A date that moved counts toward its current
// list.
async function readPropheciesPassages(
  user: UserId,
  now?: Date,
): Promise<PropheciesPassages> {
  "use cache";
  await keepGrimoiresReadToday(user);
  return await withAppErrors("readDateLists", async () => {
    const db = getDb();
    const rows = await db
      .select({
        questId: quests.id,
        grimoireName: quests.name,
        id: passages.id,
        name: passages.name,
        today: sql<string>`${ownerToday(now)}::text`,
        life: quests.life,
        owner: quests.userId,
      })
      .from(passages)
      .innerJoin(quests, eq(quests.id, passages.questId))
      .innerJoin(users, eq(users.id, quests.userId))
      .where(
        and(
          eq(passages.type, "date"),
          eq(quests.status, "active"),
          grimoireOpenTo(user),
          passageOpenTo(user),
        ),
      )
      .orderBy(quests.createdAt, quests.id, passages.position);
    const choices = rows.map(({ questId, grimoireName, id, name, today }) => ({
      questId: GRIMOIRE_ID.parse(questId),
      grimoireName,
      id: PASSAGE_ID.parse(id),
      name,
      today,
    }));
    if (choices.length === 0) {
      return { choices, defaultPassage: undefined };
    }
    const [latest] = await db
      .select({ listId: spells.listId })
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
      .where(and(isNotNull(spells.day), spellOpenTo(user)))
      .orderBy(desc(events.recordedAt), desc(spells.id))
      .limit(1);
    const offered = choices.find(({ id }) => id === latest?.listId);
    if (offered !== undefined) {
      return { choices, defaultPassage: offered.id };
    }
    // Existing Life passages can still have the original default name.
    const life = rows.find(
      ({ life: ownLife, owner, name }) =>
        ownLife &&
        owner === user &&
        (name === STARTING_DATES_NAME || name === "Dates"),
    );
    const fallback = choices.find(({ id }) => id === life?.id) ?? choices[0];
    return { choices, defaultPassage: fallback?.id };
  });
}

export { readComingUp, readGrimoireToday, readPropheciesPassages };
