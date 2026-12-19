// The reads of a quest's lists: the lists Overview and pages show, and the
// one a save or move starts from.
import { and, eq } from "drizzle-orm";
import { type Database, getDb } from "@/server/infrastructure/db/client.ts";
import { keepGrimoireRead } from "@/server/infrastructure/db/grimoire-read-cache.ts";
import { passageOpenTo } from "@/server/infrastructure/db/owner-scope.ts";
import { passages } from "@/server/infrastructure/db/tables/passages.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { GrimoireId, UserId } from "@/shared/domain/ids.ts";
import {
  PASSAGE_ID,
  PASSAGE_KIND,
  type PassageId,
} from "@/shared/domain/passages/passage.ts";

function toPassage(row: typeof passages.$inferSelect): Passage {
  return {
    name: row.name,
    type: PASSAGE_KIND.parse(row.type),
    id: PASSAGE_ID.parse(row.id),
    position: row.position,
    version: row.version,
  };
}

async function readPassages(
  user: UserId,
  questId: GrimoireId,
): Promise<Passage[]> {
  "use cache";
  keepGrimoireRead(user, questId);
  return await withAppErrors("readLists", async () => {
    const rows = await getDb()
      .select()
      .from(passages)
      .where(and(eq(passages.questId, questId), passageOpenTo(user)))
      .orderBy(passages.position);
    return rows.map(toPassage);
  });
}

async function readGrimoirePassage(
  user: UserId,
  questId: GrimoireId,
  listId: PassageId,
): Promise<Passage | undefined> {
  "use cache";
  keepGrimoireRead(user, questId);
  return await withAppErrors("read quest list", () =>
    readPassage(getDb(), user, questId, listId),
  );
}

// The list in the quest when it is open to user, read from db, which may be
// a transaction.
async function readPassage(
  db: Database,
  user: UserId,
  questId: GrimoireId,
  listId: PassageId,
): Promise<Passage | undefined> {
  const [row] = await db
    .select()
    .from(passages)
    .where(
      and(
        eq(passages.questId, questId),
        eq(passages.id, listId),
        passageOpenTo(user),
      ),
    );
  if (row === undefined) {
    return undefined;
  }
  return toPassage(row);
}

export { readGrimoirePassage, readPassage, readPassages, toPassage };
