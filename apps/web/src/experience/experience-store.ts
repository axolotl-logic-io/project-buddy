// Each user's event counts, one row per point (src/db/tables/events.ts).
// The stores that save what a user does gain and lose counts in the same
// transaction, so a point is there exactly while what gave it stands.
import { and, desc, eq, inArray } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client.ts";
import { events } from "@/db/tables/events.ts";
import type {
  Event,
  Experience,
  RecordedEventKind,
} from "@/experience/experience.ts";
import type { Monster, MonsterId } from "@/fights/monsters.ts";
import { readActivityNow } from "@/health/health-store.ts";
import type { QuestId, UserId } from "@/ids.ts";

import type { Cadence } from "@/streaks/streaks.ts";

// Who gains counts, and the quest they did it in.
interface PointGainer {
  readonly user: UserId;
  readonly questId: QuestId;
  readonly at?: Date;
  readonly checkOffCadence?: Cadence | undefined;
}

// Gives the user a point in the event for each source. The transaction
// must lock the acting account before the quest to match account deletion.
async function recordEvents(
  tx: Transaction,
  { user, questId, at, checkOffCadence }: PointGainer,
  event: RecordedEventKind,
  sources: readonly string[],
): Promise<void> {
  if (sources.length === 0) {
    return;
  }
  await tx.insert(events).values(
    sources.map((source) => ({
      userId: user,
      event,
      questId,
      source,
      gainedAt: at,
      recordedAt: at,
      checkOffCadence,
    })),
  );
}

// Takes back the newest point the event gained from each source, whoever
// gained it.
async function takeBackEvents(
  database: Database,
  event: Event,
  questId: QuestId,
  sources: readonly string[],
): Promise<void> {
  if (sources.length === 0) {
    return;
  }
  const newest = database
    .selectDistinctOn([events.source], { id: events.id })
    .from(events)
    .where(
      and(
        eq(events.questId, questId),
        eq(events.event, event),
        inArray(events.source, [...sources]),
      ),
    )
    .orderBy(events.source, desc(events.gainedAt), desc(events.id));
  await database.delete(events).where(inArray(events.id, newest));
}

async function latestCheckOff(
  db: Database,
  questId: QuestId,
  taskNumber: number,
): Promise<typeof events.$inferSelect | undefined> {
  const [row] = await db
    .select()
    .from(events)
    .where(
      and(
        eq(events.questId, questId),
        eq(events.event, "checking-off"),
        eq(events.source, String(taskNumber)),
      ),
    )
    .orderBy(desc(events.gainedAt), desc(events.id))
    .limit(1);
  return row;
}

// Experience includes slayings from the same cached replay Home reads.
async function readExperience(user: UserId): Promise<Experience> {
  const { experience } = await readActivityNow(user);
  return experience;
}

interface MonsterDamage {
  readonly monster: Pick<Monster, "id" | "name">;
  readonly amount: number;
}

interface MonsterSlayings {
  readonly monster: Pick<Monster, "id" | "name">;
  readonly count: number;
}

// Running totals a notice can compare before and after an action: the
// user's experience, how many check-offs and word saves they have made, the
// health their check-offs restored, the damage they dealt each monster and
// how many times they have slain each one.
interface FeedbackTotals {
  readonly experience: number;
  readonly checkOffs: number;
  readonly wordSaves: number;
  readonly healing: number;
  readonly damage: readonly MonsterDamage[];
  readonly slain: readonly MonsterSlayings[];
}

// Use the same replay as the Activity Log. Healing is the amount actually
// restored after the cap, and a hit can deal fractional damage.
async function readFeedbackTotals(user: UserId): Promise<FeedbackTotals> {
  const { experience, days } = await readActivityNow(user);
  let healing = 0;
  let wordSaves = 0;
  const damage = new Map<MonsterId, MonsterDamage>();
  const slain = new Map<MonsterId, MonsterSlayings>();
  for (const { entries } of days) {
    for (const entry of entries) {
      healing += Math.max(0, entry.health);
      if (entry.kind === "word-save") {
        wordSaves += 1;
      }
      if (entry.kind === "checking-off" || entry.kind === "word-save") {
        for (const {
          monster: { id, name },
          damage: dealt,
        } of entry.hits) {
          const amount = (damage.get(id)?.amount ?? 0) + dealt;
          damage.set(id, { monster: { id, name }, amount });
        }
      }
      if (entry.kind === "slaying") {
        const { id, name } = entry.monster;
        const count = (slain.get(id)?.count ?? 0) + 1;
        slain.set(id, { monster: { id, name }, count });
      }
    }
  }
  return {
    experience: experience.experience,
    checkOffs: experience.counts["checking-off"],
    wordSaves,
    healing,
    damage: [...damage.values()],
    slain: [...slain.values()],
  };
}

export type { FeedbackTotals, MonsterDamage, MonsterSlayings };
export {
  latestCheckOff,
  readExperience,
  readFeedbackTotals,
  recordEvents,
  takeBackEvents,
};
