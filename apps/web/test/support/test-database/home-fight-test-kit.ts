import { eq, sql } from "drizzle-orm";
import type { User } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { fightRecords } from "@/db/tables/fights.ts";
import { users } from "@/db/tables/users.ts";
import {
  FIGHT_ID,
  type FightId,
  type ParticipantResult,
} from "@/fights/fight.ts";
import type { MonsterId } from "@/fights/monsters.ts";

async function seedHomeFight(
  user: User,
  monster: MonsterId,
  startedAt: Date,
  result?: Omit<ParticipantResult, "joinedAt">,
): Promise<FightId> {
  return await getDb().transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        healthSince: sql`least(${users.healthSince}, ${startedAt.toISOString()}::timestamptz)`,
      })
      .where(eq(users.id, user.id));
    let settled;
    if (result !== undefined) {
      settled = { outcome: result.outcome, participants: { [user.id]: { ...result, joinedAt: startedAt } } };
    }
    const [fight] = await tx
      .insert(fightRecords)
      .values({ userId: user.id, monster, startedAt, settled })
      .returning({ id: fightRecords.id });
    return FIGHT_ID.parse(fight?.id);
  });
}

export { seedHomeFight };
