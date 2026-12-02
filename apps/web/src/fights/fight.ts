import { z } from "zod";
import type { Monster } from "@/fights/monsters.ts";
import { QUEST_ID, type QuestId, USER_ID } from "@/ids.ts";
import { CADENCES } from "@/streaks/streaks.ts";

const FIGHT_ID = z.guid().brand<"FightId">();
type FightId = z.infer<typeof FIGHT_ID>;

const INSTANT = z.iso.datetime().transform((value) => new Date(value));
const QUEST_REF = z.object({ id: QUEST_ID, name: z.string() });
type QuestRef = z.infer<typeof QUEST_REF>;

const PARTICIPANT_RESULT = z.object({
  joinedAt: INSTANT,
  outcome: z.enum(["slaying", "defeated", "fled"]),
  endedAt: INSTANT,
  hits: z.array(z.guid()),
  damage: z.array(
    z.object({
      at: INSTANT,
      quest: QUEST_REF,
      tasks: z.array(z.string()),
      cadence: z.enum(CADENCES),
    }),
  ),
});

const SETTLED_FIGHT = z.object({
  outcome: PARTICIPANT_RESULT.shape.outcome,
  participants: z.record(USER_ID, PARTICIPANT_RESULT),
});

type ParticipantResult = z.infer<typeof PARTICIPANT_RESULT>;
type SettledFight = z.infer<typeof SETTLED_FIGHT>;
type MissedPeriods = ParticipantResult["damage"][number];

interface Fight {
  readonly id: FightId;
  readonly monster: Monster;
  readonly startedAt: Date;
  readonly fledAt: Date | null;
  readonly settled: SettledFight | undefined;
  readonly quest?: QuestRef;
  readonly startedBy?: string | undefined;
  readonly fledBy?: string | undefined;
}

interface FightInProgress {
  readonly id: FightId;
  readonly monster: Monster;
  readonly hitPointsLeft: number;
}

interface QuestFight extends FightInProgress {
  readonly quest: QuestRef;
  readonly participating: boolean;
}

type FightScope = QuestId | undefined;

export type {
  Fight,
  FightId,
  FightInProgress,
  FightScope,
  MissedPeriods,
  ParticipantResult,
  QuestFight,
  QuestRef,
  SettledFight,
};
export { FIGHT_ID, SETTLED_FIGHT };
