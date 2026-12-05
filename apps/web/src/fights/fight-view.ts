import type { FightInProgress } from "@/fights/fight.ts";
import type { Monster } from "@/fights/monsters.ts";
import type { Activity, AtStake } from "@/health/health.ts";
import type { QuestId } from "@/ids.ts";
import type { Quest } from "@/quests/store.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

interface FightView {
  readonly fight: FightInProgress | undefined;
  readonly expired?: Monster | undefined;
  readonly taskCount: number;
  readonly atStake: readonly AtStake[];
  readonly reasons: readonly string[];
}

function fightView(
  activity: Activity,
  quest?: Pick<Quest, "id" | "status">,
): FightView {
  let { fight, expiredFight: expired } = activity;
  let taskCount = activity.homeFightTasks;
  const reasons: string[] = [];
  if (quest !== undefined) {
    expired = activity.expiredQuestFights?.get(quest.id);
    fight = activity.questFights.find((each) => each.quest.id === quest.id);
    taskCount = activity.questFightTasks.get(quest.id) ?? 0;
    if (fight?.participating === false) {
      if (activity.fight !== undefined) {
        reasons.push(FIGHTS_COPY.fleeToJoin(activity.fight));
      } else if (activity.health === 0) {
        reasons.push(FIGHTS_COPY.healToJoin);
      } else if (quest.status !== "active") {
        reasons.push(FIGHTS_COPY.inactiveJoin);
      }
    } else if (fight === undefined) {
      if (activity.fight !== undefined) {
        reasons.push(FIGHTS_COPY.fleeToStart(activity.fight));
      } else if (quest.status !== "active") {
        reasons.push(FIGHTS_COPY.inactive);
      } else if (taskCount === 0) {
        reasons.push(FIGHTS_COPY.questNoTasks);
      }
    }
  } else if (taskCount === 0) {
    reasons.push(FIGHTS_COPY.noTasks);
  }
  if (fight === undefined && activity.health === 0) {
    reasons.push(FIGHTS_COPY.noHealth);
  }
  return {
    fight,
    expired,
    taskCount,
    atStake: activity.atStake.filter(({ fightId }) => fightId === fight?.id),
    reasons,
  };
}

function badlandsHref(quest?: QuestId): string {
  if (quest === undefined) {
    return "/badlands";
  }
  return `/badlands?quest=${quest}`;
}

export type { FightView };
export { badlandsHref, fightView };
