import { z } from "zod";
import type { Monster } from "@/fights/monsters.ts";
import { QUEST_ID, type QuestId, USER_ID } from "@/ids.ts";
import { CADENCES } from "@/streaks/streaks.ts";

const FIGHT_ID = z.guid().brand<"FightId">();
type FightId = z.infer<typeof FIGHT_ID>;

const INSTANT = z.iso.datetime().transform((value) => new Date(value));
const QUEST_REF = z.object({ id: QUEST_ID, name: z.string() });
type QuestRef = z.infer<typeof QUEST_REF>;

const OUTCOME = z.enum(["slaying", "defeated", "fled", "expired"]);

const FIGHTER_HISTORY = z.object({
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

const PARTICIPANT_RESULT = FIGHTER_HISTORY.extend({
  joinedAt: INSTANT,
  outcome: OUTCOME.nullable(),
  endedAt: INSTANT,
  midnight: z.boolean().optional(),
});

type FighterHistory = z.infer<typeof FIGHTER_HISTORY>;
const FIGHTER_ID = z.guid().brand<"FighterId">();
type FighterId = z.infer<typeof FIGHTER_ID>;

interface Fighter {
  readonly id: FighterId;
  readonly joinedAt: Date;
  readonly leftAt: Date | null;
  readonly reason:
    | "fled"
    | "defeated"
    | "slaying"
    | "expired"
    | "closed"
    | "removed"
    | "release"
    | null;
  readonly history: FighterHistory | undefined;
}

const SETTLED_FIGHT = z.object({
  outcome: OUTCOME,
  questName: z.string().optional(),
  participants: z.record(USER_ID, PARTICIPANT_RESULT),
});

type ParticipantResult = z.infer<typeof PARTICIPANT_RESULT>;
type SettledFight = z.infer<typeof SETTLED_FIGHT>;
type MissedPeriods = ParticipantResult["damage"][number];

interface Fight {
  readonly id: FightId;
  readonly monster: Monster;
  readonly startedAt: Date;
  readonly deadline?: Date | undefined;
  readonly fledAt: Date | null;
  readonly settled: SettledFight | undefined;
  readonly fighters: readonly Fighter[];
  // A settled result can outlive access to its quest.
  readonly quest?: QuestRef | null;
  readonly startedBy?: string | undefined;
  readonly fledBy?: string | undefined;
}

interface FighterName {
  readonly name: string;
  readonly yourself: boolean;
}

interface FightInProgress {
  readonly id: FightId;
  readonly monster: Monster;
  readonly hitPointsLeft: number;
  readonly deadline?: FightDeadline | undefined;
  readonly quest?: QuestRef;
  readonly fighters: readonly FighterName[];
  readonly participating: boolean;
  readonly defeated: boolean;
}

interface FightDeadline {
  readonly at: Date;
  readonly timeLeft: number;
}

interface QuestFight extends FightInProgress {
  readonly quest: QuestRef;
}

type FightScope = QuestId | undefined;

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

function fightDeadline(monster: Monster, startedAt: Date): Date | undefined {
  if (monster.fightDays !== undefined) {
    return new Date(startedAt.getTime() + monster.fightDays * DAY_MS);
  }
  return undefined;
}

export type {
  Fight,
  FightDeadline,
  Fighter,
  FighterHistory,
  FighterId,
  FighterName,
  FightId,
  FightInProgress,
  FightScope,
  MissedPeriods,
  ParticipantResult,
  QuestFight,
  QuestRef,
  SettledFight,
};
export {
  DAY_MS,
  FIGHT_ID,
  FIGHTER_HISTORY,
  FIGHTER_ID,
  fightDeadline,
  HOUR_MS,
  MINUTE_MS,
  SETTLED_FIGHT,
};
