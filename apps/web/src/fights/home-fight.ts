import { z } from "zod";
import type { Monster } from "@/fights/monsters.ts";
import { QUEST_ID } from "@/ids.ts";
import { CADENCES } from "@/streaks/streaks.ts";

const FIGHT_ID = z.guid().brand<"FightId">();
type FightId = z.infer<typeof FIGHT_ID>;

const INSTANT = z.iso.datetime().transform((value) => new Date(value));
const SETTLED_FIGHT = z.object({
  outcome: z.enum(["slaying", "defeated", "fled"]),
  endedAt: INSTANT,
  hits: z.array(z.guid()),
  damage: z.array(
    z.object({
      at: INSTANT,
      quest: z.object({ id: QUEST_ID, name: z.string() }),
      tasks: z.array(z.string()),
      cadence: z.enum(CADENCES),
    }),
  ),
});

type SettledFight = z.infer<typeof SETTLED_FIGHT>;
type MissedPeriods = SettledFight["damage"][number];

interface Fight {
  readonly id: FightId;
  readonly monster: Monster;
  readonly startedAt: Date;
  readonly fledAt: Date | null;
  readonly settled: SettledFight | undefined;
}

interface HomeFight {
  readonly id: FightId;
  readonly monster: Monster;
  readonly hitPointsLeft: number;
}

export type { Fight, FightId, HomeFight, MissedPeriods, SettledFight };
export { FIGHT_ID, SETTLED_FIGHT };
