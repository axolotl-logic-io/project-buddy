// The reads of a list's items. The writes of items read them the same way,
// and lock them as they change them.
import { and, eq } from "drizzle-orm";
import { getDb, type Transaction } from "@/server/infrastructure/db/client.ts";
import { databaseNow } from "@/server/infrastructure/db/database-clock.ts";
import { keepGrimoireReadToday } from "@/server/infrastructure/db/grimoire-read-cache.ts";
import {
  type SpellColumns,
  spellColumnsAt,
} from "@/server/infrastructure/db/grimoire-today.ts";
import { spellOpenTo } from "@/server/infrastructure/db/owner-scope.ts";
import { spells } from "@/server/infrastructure/db/tables/passages.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import type { GrimoireId, UserId } from "@/shared/domain/ids.ts";
import type { PassageId } from "@/shared/domain/passages/passage.ts";
import { SPELL_ID, type SpellId } from "@/shared/domain/passages/spell.ts";

type Row = typeof spells.$inferSelect;

function toSpell(row: Row): Spell {
  return {
    id: SPELL_ID.parse(row.id),
    text: row.text,
    taskNumber: row.taskNumber,
    checkedOff: row.checkedOff,
    recurring: row.recurring,
    cadence: row.cadence,
    day: row.day,
    createdAt: row.createdAt,
  };
}

// The list's items, with each counted checked off as the columns say, in
// their saved order; a Dates list's dates in day order before that.
function passageRows(
  tx: Transaction | ReturnType<typeof getDb>,
  user: UserId,
  {
    questId,
    listId,
    lock = false,
    itemId,
  }: {
    readonly questId: GrimoireId;
    readonly listId: PassageId;
    readonly lock?: boolean;
    readonly itemId?: SpellId | undefined;
  },
  columns: SpellColumns,
): Promise<(Row & { readonly savedCheckedOff: boolean })[]> {
  let item: ReturnType<typeof eq> | undefined;
  if (itemId !== undefined) {
    item = eq(spells.id, itemId);
  }
  const query = tx
    .select({ ...columns, savedCheckedOff: spells.checkedOff })
    .from(spells)
    .where(
      and(
        eq(spells.questId, questId),
        eq(spells.listId, listId),
        item,
        spellOpenTo(user),
      ),
    )
    .orderBy(spells.day, spells.position, spells.id);
  if (lock === true) {
    return Promise.resolve(query.for("update"));
  }
  return Promise.resolve(query);
}

// The list's items, each checked off or not at the instant now. It is read
// inside a cached read, which it keeps until the quest's next midnight.
async function readSpells(
  user: UserId,
  questId: GrimoireId,
  listId: PassageId,
  now: Date,
): Promise<Spell[]> {
  await keepGrimoireReadToday(user, questId);
  return await withAppErrors("readListItems", async () => {
    const rows = await passageRows(
      getDb(),
      user,
      { questId, listId },
      spellColumnsAt(now),
    );
    return rows.map(toSpell);
  });
}

// The list's items now, by the database's clock, for the quest's page.
async function readSpellsNow(
  user: UserId,
  questId: GrimoireId,
  listId: PassageId,
): Promise<Spell[]> {
  "use cache";
  return await readSpells(user, questId, listId, await databaseNow());
}

export { passageRows, readSpells, readSpellsNow };
