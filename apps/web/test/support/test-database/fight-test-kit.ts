import { and, eq, inArray, sql } from "drizzle-orm";
import type { User } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { events } from "@/db/tables/events.ts";
import { fighters, fightRecords } from "@/db/tables/fights.ts";
import { quests } from "@/db/tables/quests.ts";
import { users } from "@/db/tables/users.ts";
import { FIGHT_ID, type FightId, fightDeadline } from "@/fights/fight.ts";
import { type MonsterId, monsterById } from "@/fights/monsters.ts";
import type { QuestId } from "@/ids.ts";
import { ensureLife } from "@/quests/store.ts";

async function seedFight(
  user: User,
  monster: MonsterId,
  startedAt: Date,
  {
    quest,
    deadline,
    members = [],
    fledAt,
    slainAt,
  }: {
    readonly quest?: QuestId;
    readonly deadline?: Date;
    readonly members?: readonly User[];
    readonly fledAt?: Date;
    readonly slainAt?: Date;
  } = {},
): Promise<FightId> {
  if (slainAt !== undefined && quest === undefined) {
    await ensureLife(user.id);
  }
  return await getDb().transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        healthSince: sql`least(${users.healthSince}, ${startedAt.toISOString()}::timestamptz)`,
      })
      .where(
        inArray(
          users.id,
          [user, ...members].map((fighter) => fighter.id),
        ),
      );
    const sheet = monsterById(monster);
    if (sheet === undefined) {
      throw new Error("Missing fight fixture stat sheet");
    }
    const closedAt = fledAt ?? (slainAt && new Date(slainAt.getTime() + 1));
    let userId: User["id"] | undefined = user.id;
    if (quest !== undefined) {
      userId = undefined;
    }
    const [record] = await tx
      .insert(fightRecords)
      .values({
        userId,
        questId: quest,
        startedBy: user.id,
        monster,
        startedAt,
        deadline: deadline ?? fightDeadline(sheet, startedAt),
        closedAt,
        fledAt,
      })
      .returning({ id: fightRecords.id });
    const id = FIGHT_ID.parse(record?.id);
    await tx.insert(fighters).values(
      [user, ...members].map((fighter): typeof fighters.$inferInsert => ({
        fightId: id,
        userId: fighter.id,
        joinedAt: startedAt,
        leftAt: closedAt,
        reason: closedAt && "closed",
      })),
    );
    if (slainAt !== undefined) {
      const [life] = await tx
        .select({ id: quests.id })
        .from(quests)
        .where(and(eq(quests.userId, user.id), eq(quests.life, true)));
      const checkedIn = quest ?? life?.id;
      if (checkedIn === undefined) {
        throw new Error("Missing quest for fight fixture check-offs");
      }
      await tx.insert(events).values(
        Array.from(
          { length: sheet.hitPoints },
          (): typeof events.$inferInsert => ({
            userId: user.id,
            event: "checking-off",
            questId: checkedIn,
            source: crypto.randomUUID(),
            gainedAt: slainAt,
            recordedAt: slainAt,
            checkOffCadence: "daily",
          }),
        ),
      );
    }
    return id;
  });
}

export { seedFight };
