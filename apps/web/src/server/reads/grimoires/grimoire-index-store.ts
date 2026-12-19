// Each grimoire open to the user, with its passage count, open tasks and last activity.
import { and, desc, eq, not, sql } from "drizzle-orm";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { databaseNow } from "@/server/infrastructure/db/database-clock.ts";
import { keepGrimoiresReadToday } from "@/server/infrastructure/db/grimoire-read-cache.ts";
import { CHECKED_OFF_NOW } from "@/server/infrastructure/db/grimoire-today.ts";
import {
  eventOwnedBy,
  grimoireOpenTo,
  passageOpenTo,
  spellOpenTo,
} from "@/server/infrastructure/db/owner-scope.ts";
import { keepRead } from "@/server/infrastructure/db/read-cache.ts";
import { events } from "@/server/infrastructure/db/tables/events.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import {
  passages,
  spells,
} from "@/server/infrastructure/db/tables/passages.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import {
  GRIMOIRE_COLUMNS,
  toGrimoires,
} from "@/server/reads/grimoires/grimoire-reads.ts";
import { SHARING_COLUMNS } from "@/server/reads/grimoires/grimoire-sharing.ts";
import type { GrimoireEntry } from "@/shared/contracts/grimoires/grimoire-entry.ts";
import type { UserId } from "@/shared/domain/ids.ts";

// The outer quest of a correlated subquery, written in full so the
// subquery refers to it.
const OUTER_GRIMOIRE = sql.raw(`"quests"."id"`);

// Keep the Library activity clock for one minute.
const COUNTED_TO_SECONDS = 60;

// Every quest open to the user, newest activity first.
async function readGrimoireEntries(
  user: UserId,
): Promise<readonly GrimoireEntry[]> {
  "use cache";
  await keepGrimoiresReadToday(user);
  return await withAppErrors("readQuestEntries", async () => {
    const db = getDb();
    const spellAdded = db
      .select({ time: sql`max(${spells.createdAt})` })
      .from(spells)
      .where(
        and(sql`${spells.questId} = ${OUTER_GRIMOIRE}`, spellOpenTo(user)),
      );
    const event = db
      .select({ time: sql`max(${events.gainedAt})` })
      .from(events)
      .where(
        and(sql`${events.questId} = ${OUTER_GRIMOIRE}`, eventOwnedBy(user)),
      );
    const open = db
      .select({ count: sql`count(*)` })
      .from(spells)
      .innerJoin(passages, eq(passages.id, spells.listId))
      .where(
        and(
          sql`${spells.questId} = ${OUTER_GRIMOIRE}`,
          spellOpenTo(user),
          passageOpenTo(user),
          eq(passages.type, "task"),
          not(CHECKED_OFF_NOW),
        ),
      );
    const passageCount = db
      .select({ count: sql`count(*)` })
      .from(passages)
      .where(
        and(sql`${passages.questId} = ${OUTER_GRIMOIRE}`, passageOpenTo(user)),
      );
    const lastActive = sql`greatest(${quests.createdAt}, (${spellAdded}), (${event}))`;
    const rows = await db
      .select({
        ...GRIMOIRE_COLUMNS,
        ...SHARING_COLUMNS,
        lastActive: lastActive.mapWith(quests.createdAt),
        openTasks: sql`(${open})`.mapWith(Number),
        passageCount: sql`(${passageCount})`.mapWith(Number),
      })
      .from(quests)
      .where(grimoireOpenTo(user))
      .orderBy(desc(lastActive), desc(quests.id));
    const read = toGrimoires(user, rows);
    return rows.flatMap((row) => {
      const quest = read.find(({ id }) => id === row.id);
      if (quest === undefined) {
        return [];
      }
      return [
        {
          quest,
          lastActive: row.lastActive,
          openTasks: row.openTasks,
          passageCount: row.passageCount,
        },
      ];
    });
  });
}

// Use the same clock as the stored activity timestamps.
async function readLibraryTime(user: UserId): Promise<Date> {
  "use cache";
  keepRead(user, [], COUNTED_TO_SECONDS);
  return await databaseNow();
}

export { readGrimoireEntries, readLibraryTime };
