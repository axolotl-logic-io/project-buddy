// How the stores keep their reads of quests (src/server/infrastructure/db/read-cache.ts). A read
// through one quest is tagged with that quest. A read across the user's
// quests, such as Home's, is tagged with every quest open to them, so a
// change in any of them, including one that adds the first row the read
// would find, expires it. A read that depends on today is kept until the
// next midnight of the quests it reads (src/server/infrastructure/db/grimoire-today.ts).
import { eq, inArray, or, type SQL, sql } from "drizzle-orm";
import { getDb } from "@/server/infrastructure/db/client.ts";
import {
  grimoireOpenTo,
  grimoirePendingFor,
} from "@/server/infrastructure/db/owner-scope.ts";
import {
  expireReads,
  keepRead,
} from "@/server/infrastructure/db/read-cache.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import { zoteroNotes } from "@/server/infrastructure/db/tables/zotero.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import {
  type GrimoireId,
  parseGrimoireId,
  type UserId,
} from "@/shared/domain/ids.ts";

// Seconds from now to the next midnight in the time zone of the quest's
// owner, at least one.
const SECONDS_TO_MIDNIGHT: SQL<number> = sql<number>`greatest(1, ceil(extract(epoch from (date_trunc('day', now() at time zone ${users.timeZone}) + interval '1 day') - (now() at time zone ${users.timeZone}))))::int`;

interface OpenGrimoire {
  readonly id: GrimoireId;
  readonly secondsToMidnight: number;
}

function openGrimoires(user: UserId): Promise<readonly OpenGrimoire[]> {
  return withAppErrors("openQuests", async () => {
    const rows = await getDb()
      .select({ id: quests.id, secondsToMidnight: SECONDS_TO_MIDNIGHT })
      .from(quests)
      .innerJoin(users, eq(users.id, quests.userId))
      .where(grimoireOpenTo(user));
    return rows.flatMap(({ id, secondsToMidnight }) => {
      const questId = parseGrimoireId(id);
      if (questId === undefined) {
        return [];
      }
      return [{ id: questId, secondsToMidnight }];
    });
  });
}

function soonestMidnight(open: readonly OpenGrimoire[]): number | undefined {
  if (open.length === 0) {
    return undefined;
  }
  return Math.min(...open.map(({ secondsToMidnight }) => secondsToMidnight));
}

// Keeps a read across every quest open to user that does not depend on the
// date, such as their quests' names.
async function keepGrimoiresRead(user: UserId): Promise<void> {
  const open = await openGrimoires(user);
  keepRead(
    user,
    open.map(({ id }) => id),
  );
}

// Keeps a read across every quest open to user that depends on today.
async function keepGrimoiresReadToday(user: UserId): Promise<void> {
  const open = await openGrimoires(user);
  keepRead(
    user,
    open.map(({ id }) => id),
    soonestMidnight(open),
  );
}

// Keeps a read through one quest that does not depend on the date.
function keepGrimoireRead(user: UserId, quest: GrimoireId): void {
  keepRead(user, [quest]);
}

// Keeps a read through one quest that depends on today. A quest not open to
// user is kept until their account changes, as any read is.
async function keepGrimoireReadToday(
  user: UserId,
  quest: GrimoireId,
): Promise<void> {
  const open = await openGrimoires(user);
  keepRead(
    user,
    [quest],
    soonestMidnight(open.filter(({ id }) => id === quest)),
  );
}

// Expires reads that show the user's name or their quests' day. A reference
// note can still show the user's name after they leave its quest.
async function expireAccountReads(user: UserId): Promise<void> {
  const rows = await withAppErrors("expireAccountReads", () => {
    const db = getDb();
    return db
      .select({ id: quests.id })
      .from(quests)
      .where(
        or(
          grimoireOpenTo(user),
          grimoirePendingFor(user),
          inArray(
            quests.id,
            db
              .select({ questId: zoteroNotes.questId })
              .from(zoteroNotes)
              .where(eq(zoteroNotes.writtenBy, user)),
          ),
        ),
      );
  });
  expireReads({
    accounts: [user],
    quests: rows.flatMap(({ id }) => parseGrimoireId(id) ?? []),
  });
}

export {
  expireAccountReads,
  keepGrimoireRead,
  keepGrimoireReadToday,
  keepGrimoiresRead,
  keepGrimoiresReadToday,
};
