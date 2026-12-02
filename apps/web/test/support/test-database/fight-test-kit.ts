import { inArray, sql } from "drizzle-orm";
import type { User } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { fightRecords } from "@/db/tables/fights.ts";
import { users } from "@/db/tables/users.ts";
import {
  FIGHT_ID,
  type FightId,
  type ParticipantResult,
  type SettledFight,
} from "@/fights/fight.ts";
import type { MonsterId } from "@/fights/monsters.ts";
import type { QuestId } from "@/ids.ts";

async function seedFight(
  user: User,
  monster: MonsterId,
  startedAt: Date,
  {
    quest,
    members = [],
    result,
  }: {
    readonly quest?: QuestId;
    readonly members?: readonly User[];
    readonly result?: Omit<ParticipantResult, "joinedAt">;
  } = {},
): Promise<FightId> {
  return await getDb().transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        healthSince: sql`least(${users.healthSince}, ${startedAt.toISOString()}::timestamptz)`,
      })
      .where(
        inArray(
          users.id,
          [user, ...members].map(({ id }) => id),
        ),
      );
    let settled: SettledFight | undefined;
    if (result !== undefined) {
      settled = {
        outcome: result.outcome,
        participants: { [user.id]: { ...result, joinedAt: startedAt } },
      };
    }
    let userId: User["id"] | undefined = user.id;
    if (quest !== undefined) {
      userId = undefined;
    }
    const [fight] = await tx
      .insert(fightRecords)
      .values({
        userId,
        questId: quest,
        startedBy: user.id,
        monster,
        startedAt,
        settled,
      })
      .returning({ id: fightRecords.id });
    return FIGHT_ID.parse(fight?.id);
  });
}

export { seedFight };
