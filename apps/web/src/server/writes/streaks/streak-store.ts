// Marks a quest's recurring task done or not for a period, for its streaks
// (src/shared/domain/streaks/streaks.ts). The history and tasks Home reads
// are in src/server/reads/streaks/streak-reads.ts.
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { lockAccountForWrite } from "@/server/infrastructure/db/account-write-lock.ts";
import { inTransaction } from "@/server/infrastructure/db/client.ts";
import {
  databaseInstant,
  databaseNow,
} from "@/server/infrastructure/db/database-clock.ts";
import { lockPassageGrimoires } from "@/server/infrastructure/db/grimoire-write-lock.ts";
import { spellOpenTo } from "@/server/infrastructure/db/owner-scope.ts";
import { expireReads } from "@/server/infrastructure/db/read-cache.ts";
import { events } from "@/server/infrastructure/db/tables/events.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import { spells } from "@/server/infrastructure/db/tables/passages.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import { recordCheckOff } from "@/server/writes/experience/experience-store.ts";
import { changeWithin } from "@/server/writes/passages/spell-store.ts";
import type { GrimoireId, UserId } from "@/shared/domain/ids.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { SPELL_ID } from "@/shared/domain/passages/spell.ts";
import {
  addPeriods,
  localDate,
  type MarkChange,
  periodOf,
  STREAK_TABLE_PERIODS,
} from "@/shared/domain/streaks/streaks.ts";

// Mark the selected period by the quest owner's clock. The current period
// uses the ordinary check-off and its Undo. Earlier periods edit history.
async function markTaskPeriod(
  user: UserId,
  questId: GrimoireId,
  change: MarkChange,
  now?: Date,
): Promise<boolean> {
  const marked = await withAppErrors("markTaskPeriod", () =>
    inTransaction(async (tx) => {
      if (!(await lockAccountForWrite(tx, user))) {
        return false;
      }
      const [quest] = await lockPassageGrimoires(tx, user, [questId]);
      if (quest?.status !== "active") {
        return false;
      }
      const [task] = await tx
        .select({
          id: spells.id,
          listId: spells.listId,
          createdAt: spells.createdAt,
          cadence: spells.cadence,
          timeZone: users.timeZone,
          today: sql<string>`(${databaseInstant(now)} at time zone ${users.timeZone})::date::text`,
        })
        .from(spells)
        .innerJoin(quests, eq(quests.id, spells.questId))
        .innerJoin(users, eq(users.id, quests.userId))
        .where(
          and(
            eq(spells.questId, questId),
            eq(spells.taskNumber, change.number),
            eq(spells.recurring, true),
            spellOpenTo(user),
          ),
        )
        .for("update", { of: spells });
      if (task === undefined) {
        return false;
      }
      const { cadence, timeZone, today } = task;
      const period = periodOf(change.date, cadence);
      const current = periodOf(today, cadence);
      if (period === current) {
        const version = await changeWithin(
          tx,
          user,
          { questId, listId: PASSAGE_ID.parse(task.listId) },
          {
            kind: "check",
            id: SPELL_ID.parse(task.id),
            checkedOff: change.done,
          },
        );
        return typeof version === "number";
      }
      if (
        period > current ||
        period < addPeriods(today, cadence, 1 - STREAK_TABLE_PERIODS)
      ) {
        return false;
      }
      const ownerDate = sql`coalesce(${events.checkOffDay}, (${events.gainedAt} at time zone ${timeZone})::date)`;
      const inPeriod = and(
        eq(events.questId, questId),
        eq(events.event, "checking-off"),
        eq(events.source, String(change.number)),
        gte(ownerDate, sql`${period}::date`),
        lt(ownerDate, sql`${addPeriods(period, cadence, 1)}::date`),
      );
      if (!change.done) {
        await tx.delete(events).where(inPeriod);
        return true;
      }
      const [already] = await tx
        .select({ id: events.id })
        .from(events)
        .where(inPeriod)
        .limit(1);
      // The period's first date, or the date the task was added when that
      // falls inside the period, so the check-off counts after it.
      const added = localDate(task.createdAt, timeZone);
      let date = period;
      if (periodOf(added, cadence) === period) {
        date = added;
      }
      if (already === undefined) {
        // Noon that day, well inside it in the owner's time zone.
        await recordCheckOff(
          tx,
          { user, questId },
          { source: String(change.number), cadence },
          {
            gainedAt: sql`(${date}::date + time '12:00') at time zone ${task.timeZone}`,
            recordedAt: now ?? (await databaseNow(tx)),
          },
        );
      }
      return true;
    }),
  );
  expireReads({ accounts: [user], quests: [questId] });
  return marked;
}

export { markTaskPeriod };
