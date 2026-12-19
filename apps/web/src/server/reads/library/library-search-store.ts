import { and, eq, inArray, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { containsText } from "@/server/infrastructure/db/contains-text.ts";
import {
  databaseInstant,
  databaseNow,
} from "@/server/infrastructure/db/database-clock.ts";
import { keepGrimoiresReadToday } from "@/server/infrastructure/db/grimoire-read-cache.ts";
import {
  checkedOffOnDate,
  dateInTimeZone,
} from "@/server/infrastructure/db/grimoire-today.ts";
import { passageOpenTo } from "@/server/infrastructure/db/owner-scope.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import {
  passages,
  spells,
} from "@/server/infrastructure/db/tables/passages.ts";
import { tallyDays } from "@/server/infrastructure/db/tables/tallies.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import { zoteroReferences } from "@/server/infrastructure/db/tables/zotero.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import { readEssaySummary } from "@/server/reads/essays/essay-reads.ts";
import {
  SHARING_COLUMNS,
  type SharingRow,
  sharingOf,
} from "@/server/reads/grimoires/grimoire-sharing.ts";
import {
  type Repeats,
  taskSearchColumns,
  withTaskRepeats,
} from "@/server/reads/tasks/task-search-details.ts";
import type {
  LibraryGrimoire,
  LibraryPassage,
  LibrarySpellPassage,
} from "@/shared/contracts/library/library-search.ts";
import { parseGrimoireId, type UserId } from "@/shared/domain/ids.ts";
import {
  type DateDistance,
  distance,
  isPast,
} from "@/shared/domain/passages/dates.ts";
import {
  PASSAGE_ID,
  PASSAGE_KIND,
  SPELL_PASSAGE_KIND,
  type SpellPassageKind,
} from "@/shared/domain/passages/passage.ts";
import { SPELL_ID, type SpellId } from "@/shared/domain/passages/spell.ts";
import type { LocalDate } from "@/shared/domain/streaks/streaks.ts";

const MAX_MATCHES = 200;
const GRIMOIRE_COLUMNS: typeof SHARING_COLUMNS & {
  readonly questId: typeof quests.id;
  readonly grimoireName: typeof quests.name;
  readonly life: typeof quests.life;
} = {
  questId: quests.id,
  grimoireName: quests.name,
  life: quests.life,
  ...SHARING_COLUMNS,
};
const GRIMOIRE_ORDER: readonly PgColumn[] = [
  quests.createdAt,
  quests.id,
  passages.position,
];

interface SpellMatch<Type extends SpellPassageKind> {
  readonly type: Type;
  readonly id: SpellId;
  readonly text: string;
  readonly list: LibrarySpellPassage<Type>;
  readonly quest: LibraryGrimoire;
}

type LibrarySpell =
  | SpellMatch<"plain">
  | (SpellMatch<"task"> & {
      readonly done: boolean;
      readonly earlier: boolean;
      readonly number: number | null;
      readonly repeats: Repeats | undefined;
    })
  | (SpellMatch<"date"> & {
      readonly day: LocalDate | null;
      readonly past: boolean;
      readonly distance: DateDistance | undefined;
    })
  | (SpellMatch<"quick-note"> & { readonly createdAt: Date })
  | (SpellMatch<"tally"> & {
      readonly today: LocalDate;
      readonly dayTotal: string;
      readonly total: string;
    });

interface LibrarySearch {
  readonly passages: readonly LibraryPassage[];
  readonly spells: readonly LibrarySpell[];
}

function grimoireOf(
  user: UserId,
  row: SharingRow & {
    readonly questId: string;
    readonly grimoireName: string;
    readonly life: boolean;
  },
): LibraryGrimoire | undefined {
  const id = parseGrimoireId(row.questId);
  if (id === undefined) {
    return undefined;
  }
  return {
    id,
    name: row.grimoireName,
    shared: sharingOf(user, row).kind !== "private",
    life: row.life,
  };
}

async function findPassages(
  user: UserId,
  query: string,
  now: Date,
): Promise<LibraryPassage[]> {
  const today = dateInTimeZone(databaseInstant(now), sql`${users.timeZone}`);
  const rows = await getDb()
    .select({
      ...GRIMOIRE_COLUMNS,
      id: passages.id,
      name: passages.name,
      type: passages.type,
      size: sql`case when ${passages.type} = 'zotero-collection' then (
        select count(*) from ${zoteroReferences}
        where ${zoteroReferences.listId} = ${passages.id} and not ${zoteroReferences.buried}
      ) else (
        select count(*) from ${spells}
        where ${spells.listId} = ${passages.id}
          and (${passages.type} <> 'task' or not ${checkedOffOnDate(today)})
          and (${passages.type} <> 'date' or ${spells.day} is null or ${spells.day} >= ${today})
      ) end`.mapWith(Number),
    })
    .from(passages)
    .innerJoin(quests, eq(quests.id, passages.questId))
    .innerJoin(users, eq(users.id, quests.userId))
    .where(and(passageOpenTo(user), containsText(passages.name, query)))
    .orderBy(...GRIMOIRE_ORDER)
    .limit(MAX_MATCHES);

  const matches = rows.flatMap((row): LibraryPassage[] => {
    const quest = grimoireOf(user, row);
    if (quest === undefined) {
      return [];
    }
    return [
      {
        id: PASSAGE_ID.parse(row.id),
        name: row.name,
        type: PASSAGE_KIND.parse(row.type),
        quest,
        size: row.size,
      },
    ];
  });
  return Promise.all(
    matches.map(async (passage): Promise<LibraryPassage> => {
      if (passage.type !== "essay") {
        return passage;
      }
      const { words } = await readEssaySummary(
        user,
        passage.quest.id,
        passage.id,
      );
      return { ...passage, size: words };
    }),
  );
}

async function findSpells(
  user: UserId,
  query: string,
  now: Date,
): Promise<LibrarySpell[]> {
  const grimoireDay = dateInTimeZone(
    databaseInstant(now),
    sql`${users.timeZone}`,
  );
  const rows = await getDb()
    .select({
      ...GRIMOIRE_COLUMNS,
      id: spells.id,
      text: spells.text,
      listId: passages.id,
      passageName: passages.name,
      type: passages.type,
      day: spells.day,
      today: sql<string>`${grimoireDay}::text`,
      ...taskSearchColumns(grimoireDay),
      dayTotal: sql<string>`case when ${passages.type} = 'tally' then coalesce((
        select ${tallyDays.total} from ${tallyDays}
        where ${tallyDays.listItemId} = ${spells.id}
          and ${tallyDays.questId} = ${spells.questId}
          and ${tallyDays.localDate} = ${grimoireDay}
      ), 0)::text else '0' end`,
      total: sql<string>`case when ${passages.type} = 'tally' then coalesce((
        select sum(${tallyDays.total}) from ${tallyDays}
        where ${tallyDays.listItemId} = ${spells.id}
          and ${tallyDays.questId} = ${spells.questId}
      ), 0)::text else '0' end`,
    })
    .from(spells)
    .innerJoin(passages, eq(passages.id, spells.listId))
    .innerJoin(quests, eq(quests.id, spells.questId))
    .innerJoin(users, eq(users.id, quests.userId))
    .where(
      and(
        passageOpenTo(user),
        inArray(passages.type, SPELL_PASSAGE_KIND.options),
        containsText(spells.text, query),
      ),
    )
    .orderBy(...GRIMOIRE_ORDER, spells.day, spells.position, spells.id)
    .limit(MAX_MATCHES);

  const found = await withTaskRepeats(
    user,
    now,
    rows.flatMap((row) => {
      const quest = grimoireOf(user, row);
      if (quest === undefined) {
        return [];
      }
      return [
        { ...row, quest, recurring: row.type === "task" && row.recurring },
      ];
    }),
  );

  return found.map((row): LibrarySpell => {
    const {
      day,
      today,
      done,
      earlier,
      number,
      repeats,
      createdAt,
      total,
      dayTotal,
    } = row;
    const spell = {
      id: SPELL_ID.parse(row.id),
      text: row.text,
      quest: row.quest,
    };
    const list = { id: PASSAGE_ID.parse(row.listId), name: row.passageName };
    const type = SPELL_PASSAGE_KIND.parse(row.type);
    switch (type) {
      case "task":
        return {
          ...spell,
          type,
          list: { ...list, type },
          done,
          earlier,
          number,
          repeats,
        };
      case "quick-note":
        return { ...spell, type, list: { ...list, type }, createdAt };
      case "date": {
        let howFar: DateDistance | undefined;
        if (day !== null) {
          howFar = distance(day, today);
        }
        return {
          ...spell,
          type,
          list: { ...list, type },
          day,
          past: day !== null && isPast(day, today),
          distance: howFar,
        };
      }
      case "tally":
        return {
          ...spell,
          type,
          list: { ...list, type },
          today,
          dayTotal,
          total,
        };
      default:
        return { ...spell, type, list: { ...list, type } };
    }
  });
}

// Finds passage names and searchable spell text across the user's grimoires,
// with each set of matches in grimoire and passage order.
async function searchLibrary(
  user: UserId,
  query: string,
): Promise<LibrarySearch> {
  "use cache";
  const search = query.trim();
  if (search === "") {
    return { passages: [], spells: [] };
  }
  await keepGrimoiresReadToday(user);
  return withAppErrors("searchLibrary", async () => {
    const now = await databaseNow();
    const [matchingPassages, matchingSpells] = await Promise.all([
      findPassages(user, search, now),
      findSpells(user, search, now),
    ]);
    return { passages: matchingPassages, spells: matchingSpells };
  });
}

export type { LibrarySearch, LibrarySpell };
export { searchLibrary };
