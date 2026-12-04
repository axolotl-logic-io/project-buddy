import { and, eq, type SQL, sql } from "drizzle-orm";
import { listOpenTo } from "@/accounts/owner-scope.ts";
import { getDb, type Transaction } from "@/db/client.ts";
import { databaseInstant } from "@/db/database-clock.ts";
import { essayWordChanges } from "@/db/tables/essays.ts";
import { lists } from "@/db/tables/lists.ts";
import { quests } from "@/db/tables/quests.ts";
import { users } from "@/db/tables/users.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import { recordEvents } from "@/experience/experience-store.ts";
import type { QuestId, UserId } from "@/ids.ts";
import { LIST_ID, type ListId } from "@/lists/list.ts";
import { dateInTimeZone } from "@/lists/quest-today.ts";
import { keepQuestReadToday } from "@/quests/quest-reads.ts";
import { datesUpTo } from "@/streaks/streaks.ts";
import { TALLY_DAYS } from "@/tallies/tally.ts";
import type { EssayAddress } from "./essay-store.ts";
import {
  type EssayToolsView,
  type EssayWords,
  WORDS_PER_EXPERIENCE,
} from "./essay-words.ts";
import type { NodeId } from "./outline.ts";

interface WordChange {
  readonly nodeId: NodeId;
  readonly wordsBefore: number;
  readonly wordsAfter: number;
}

interface WordWrite {
  readonly tx: Transaction;
  readonly address: EssayAddress;
  readonly user: UserId;
  readonly at: Date;
}

type ChangeKind = (typeof essayWordChanges.$inferInsert)["kind"];

const DELTA: SQL = sql`${essayWordChanges.wordsAfter} - ${essayWordChanges.wordsBefore}`;

// The running total at the end of each whole change, in the order the
// essay lock let those changes through. The day comes from the receipt
// time, which also puts each row in its sprint.
function dayProgress(essay: SQL, day: SQL): SQL {
  return sql`
    select coalesce(sum(delta), 0)::int as total,
           greatest(0, max(running) filter (where ends_change))::int as high
    from (
      select ${essayWordChanges.endsChange}, (${DELTA}) as delta,
             sum(${DELTA}) over (order by ${essayWordChanges.id}) as running
      from ${essayWordChanges}
      where ${essayWordChanges.essayId} = ${essay}
        and ${dateInTimeZone(sql`${essayWordChanges.at}`, sql`${users.timeZone}`)} = ${day}
    ) as essay_changes
  `;
}

function hundreds(words: number): number {
  return Math.floor(words / WORDS_PER_EXPERIENCE);
}

// Called under the essay lock. A split, join or restored branch has many
// rows but only one effect on the day's high point. Restoring prose changes
// the count without earning an event.
async function recordWords(
  { tx, address: { essayId, questId }, user, at }: WordWrite,
  kind: ChangeKind,
  changes: readonly WordChange[],
): Promise<void> {
  if (changes.length === 0) {
    return;
  }
  const delta = changes.reduce(
    (sum, { wordsBefore, wordsAfter }) => sum + wordsAfter - wordsBefore,
    0,
  );
  if (kind === "save" && delta > 0) {
    const day = dateInTimeZone(databaseInstant(at), sql`${users.timeZone}`);
    const progress = dayProgress(sql`${essayId}::uuid`, day);
    const [before] = await tx
      .select({
        day: sql<string>`${day}::text`,
        total: sql<number>`progress.total`,
        high: sql<number>`progress.high`,
      })
      .from(quests)
      .innerJoin(users, eq(users.id, quests.userId))
      .innerJoin(sql`lateral (${progress}) as progress`, sql`true`)
      .where(eq(quests.id, questId));
    if (before !== undefined) {
      const earned = hundreds(before.total + delta) - hundreds(before.high);
      if (earned > 0) {
        const sources = Array.from(
          { length: earned },
          (_, index) =>
            `${essayId}:${before.day}:${hundreds(before.high) + index + 1}`,
        );
        await recordEvents(tx, { user, questId, at }, "writing", sources);
      }
    }
  }
  await tx.insert(essayWordChanges).values(
    changes.map((change, index) => ({
      ...change,
      essayId,
      userId: user,
      at,
      kind,
      endsChange: index === changes.length - 1,
    })),
  );
}

// The ledger is the source of both the word count and its day totals. Fold
// earlier dates into one total because only their contribution to the
// word count is visible.
async function essayCounts(
  user: UserId,
  questId: QuestId,
  essayId?: ListId,
  now?: Date,
): Promise<readonly EssayToolsView[]> {
  const questToday = dateInTimeZone(
    databaseInstant(now),
    sql`${users.timeZone}`,
  );
  const summaryDate = sql`greatest(${dateInTimeZone(sql`${essayWordChanges.at}`, sql`${users.timeZone}`)}, ${questToday} - ${TALLY_DAYS}::int)`;
  let dayHigh = sql<number>`0`;
  let essayScope: SQL | undefined;
  if (essayId !== undefined) {
    essayScope = eq(lists.id, essayId);
    dayHigh = sql<number>`(select high from (${dayProgress(sql`${lists.id}`, questToday)}) as progress)`;
  }
  const rows = await getDb()
    .select({
      id: lists.id,
      title: lists.name,
      today: sql<string>`${questToday}::text`,
      date: sql<string | null>`days.date`,
      total: sql<number>`coalesce(days.total, 0)`,
      high: dayHigh,
    })
    .from(lists)
    .innerJoin(quests, eq(quests.id, lists.questId))
    .innerJoin(users, eq(users.id, quests.userId))
    .leftJoin(
      sql`lateral (
        select ${summaryDate}::text as date, sum(${DELTA})::int as total
        from ${essayWordChanges}
        where ${essayWordChanges.essayId} = ${lists.id}
        group by 1
      ) as days`,
      sql`true`,
    )
    .where(
      and(
        eq(lists.questId, questId),
        eq(lists.type, "essay"),
        listOpenTo(user),
        essayScope,
      ),
    )
    .orderBy(lists.position, lists.id);
  return Array.from(
    Map.groupBy(rows, ({ id }) => id),
    ([id, entries]) => {
      const [essay] = entries;
      if (essay === undefined) {
        throw new Error("Missing essay word totals");
      }
      const { title, today, high } = essay;
      const totals = new Map(entries.map(({ date, total }) => [date, total]));
      return {
        id: LIST_ID.parse(id),
        title,
        today,
        count: entries.reduce((sum, { total }) => sum + total, 0),
        days: datesUpTo(today, TALLY_DAYS).map((date) => ({
          date,
          total: totals.get(date) ?? 0,
        })),
        wordsToExperience:
          (hundreds(high) + 1) * WORDS_PER_EXPERIENCE -
          (totals.get(today) ?? 0),
      };
    },
  );
}

async function readEssayTools(
  user: UserId,
  address: EssayAddress,
  now?: Date,
): Promise<EssayToolsView | undefined> {
  "use cache";
  await keepQuestReadToday(user, address.questId);
  return withAppErrors("readEssayTools", async () => {
    const [essay] = await essayCounts(
      user,
      address.questId,
      address.essayId,
      now,
    );
    return essay;
  });
}

async function readQuestEssayWords(
  user: UserId,
  questId: QuestId,
  now?: Date,
): Promise<readonly EssayWords[]> {
  "use cache";
  await keepQuestReadToday(user, questId);
  return withAppErrors("readQuestEssayWords", () =>
    essayCounts(user, questId, undefined, now),
  );
}

export type { WordChange };
export { readEssayTools, readQuestEssayWords, recordWords };
