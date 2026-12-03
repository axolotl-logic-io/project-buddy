import type { FightInProgress } from "@/fights/fight.ts";
import type { Activity, AtStake } from "@/health/health.ts";
import type { QuestId } from "@/ids.ts";
import type { Quest } from "@/quests/store.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

interface FightView {
  readonly fight: FightInProgress | undefined;
  readonly participating: boolean;
  readonly recurringTasks: number;
  readonly atStake: readonly AtStake[];
  readonly reasons: readonly string[];
}

function fightView(
  activity: Activity,
  quest?: Pick<Quest, "id" | "status">,
): FightView {
  let { fight, recurringTasks } = activity;
  let participating = true;
  const reasons: string[] = [];
  if (quest === undefined) {
    if (recurringTasks === 0) {
      reasons.push(FIGHTS_COPY.noTasks);
    }
  } else {
    const questFight = activity.questFights.find(
      (each) => each.quest.id === quest.id,
    );
    fight = questFight;
    participating = questFight?.participating ?? true;
    recurringTasks = activity.questRecurringTasks.get(quest.id) ?? 0;
    if (quest.status !== "active") {
      reasons.push(FIGHTS_COPY.inactive);
    } else if (recurringTasks === 0) {
      reasons.push(FIGHTS_COPY.questNoTasks);
    }
  }
  if (activity.health === 0) {
    reasons.push(FIGHTS_COPY.noHealth);
  }
  return {
    fight,
    recurringTasks,
    participating,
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
