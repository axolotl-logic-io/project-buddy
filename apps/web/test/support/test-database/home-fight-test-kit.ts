import { eq, sql } from "drizzle-orm";
import type { User } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { homeFights } from "@/db/tables/home-fights.ts";
import { users } from "@/db/tables/users.ts";
import {
  FIGHT_ID,
  type FightId,
  type SettledFight,
} from "@/fights/home-fight.ts";
import type { MonsterId } from "@/fights/monsters.ts";

async function seedHomeFight(
  user: User,
  monster: MonsterId,
  startedAt: Date,
  settled?: SettledFight,
): Promise<FightId> {
  return await getDb().transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        healthSince: sql`least(${users.healthSince}, ${startedAt.toISOString()}::timestamptz)`,
      })
      .where(eq(users.id, user.id));
    const [fight] = await tx
      .insert(homeFights)
      .values({ userId: user.id, monster, startedAt, settled })
      .returning({ id: homeFights.id });
    return FIGHT_ID.parse(fight?.id);
  });
}

export { seedHomeFight };
