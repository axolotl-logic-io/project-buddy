import { z } from "zod";
import type { Monster } from "@/fights/monsters.ts";
import type { QuestId } from "@/ids.ts";
import type { Cadence } from "@/streaks/streaks.ts";

const FIGHT_ID = z.guid().brand<"FightId">();
type FightId = z.infer<typeof FIGHT_ID>;

interface QuestRef {
  readonly id: QuestId;
  readonly name: string;
}

type FightOutcome = "slaying" | "defeated" | "fled" | "expired";

const FIGHTER_ID = z.guid().brand<"FighterId">();
type FighterId = z.infer<typeof FIGHTER_ID>;

interface Fighter {
  readonly id: FighterId;
  readonly joinedAt: Date;
  readonly leftAt: Date | null;
  readonly reason: "fled" | "closed" | "removed" | "release" | null;
}

interface MissedPeriods {
  readonly at: Date;
  readonly quest: QuestRef;
  readonly tasks: string[];
  readonly cadence: Cadence;
}

interface Fight {
  readonly id: FightId;
  readonly monster: Monster;
  readonly startedAt: Date;
  readonly deadline?: Date | undefined;
  readonly fledAt: Date | null;
  readonly closedAt?: Date | undefined;
  readonly scope?: QuestId | undefined;
  readonly fighters: readonly Fighter[];
  // A fight can outlive access to its quest.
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
  readonly wordsToday: number;
  readonly checkOffsToday: number;
  readonly healingToday: number;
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
  FighterId,
  FighterName,
  FightId,
  FightInProgress,
  FightOutcome,
  FightScope,
  MissedPeriods,
  QuestFight,
  QuestRef,
};
export { DAY_MS, FIGHT_ID, FIGHTER_ID, fightDeadline, HOUR_MS, MINUTE_MS };
