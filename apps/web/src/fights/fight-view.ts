import type { Route } from "next";
import { STREAKS_ID } from "@/components/streaks-id.ts";
import type { FightInProgress } from "@/fights/fight.ts";
import type { Activity, AtStake, FightResult } from "@/health/health.ts";
import type { QuestId } from "@/ids.ts";
import type { Quest } from "@/quests/store.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

// Where to go to clear a blocker, and what the link says.
interface BlockerAction {
  readonly label: string;
  readonly href: Route;
}

// Why a fight can't start or be joined, with the way past it when the user
// can take one elsewhere.
interface FightBlocker {
  readonly text: string;
  readonly action: BlockerAction | undefined;
}

// A Fight card's state: the fight in progress, or the last one's result,
// the tasks a new fight would cover, tonight's damage at stake and what
// stops the user starting or joining one.
interface FightView {
  readonly fight: FightInProgress | undefined;
  readonly result: FightResult | undefined;
  readonly taskCount: number;
  readonly atStake: readonly AtStake[];
  readonly blockers: readonly FightBlocker[];
}

// Where the user's own fight is shown.
function fightHref(fight: FightInProgress): Route {
  if (fight.quest === undefined) {
    return "/";
  }
  return `/quests/${fight.quest.id}?panel=fight`;
}

function fightPlace(fight: FightInProgress): string {
  if (fight.quest === undefined) {
    return FIGHTS_COPY.fightOnHome;
  }
  return FIGHTS_COPY.fightInQuest(fight.quest.name);
}

function fleeBlocker(fight: FightInProgress, text: string): FightBlocker {
  return {
    text,
    action: { label: fightPlace(fight), href: fightHref(fight) },
  };
}

function healBlocker(text: string): FightBlocker {
  return {
    text,
    action: { label: FIGHTS_COPY.healAction, href: `/#${STREAKS_ID}` },
  };
}

function questBlocker(
  quest: Pick<Quest, "id" | "name">,
  text: string,
): FightBlocker {
  return {
    text,
    action: {
      label: FIGHTS_COPY.openQuest(quest.name),
      href: `/quests/${quest.id}`,
    },
  };
}

function fightView(
  activity: Activity,
  quest?: Pick<Quest, "id" | "name" | "status">,
): FightView {
  let { fight, fightResult: result } = activity;
  let taskCount = activity.homeFightTasks;
  const blockers: FightBlocker[] = [];
  if (quest !== undefined) {
    result = activity.questFightResults.get(quest.id);
    fight = activity.questFights.find((each) => each.quest.id === quest.id);
    taskCount = activity.questFightTasks.get(quest.id) ?? 0;
    if (fight?.participating === false) {
      if (activity.fight !== undefined) {
        blockers.push(
          fleeBlocker(activity.fight, FIGHTS_COPY.fleeToJoin(activity.fight)),
        );
      } else if (activity.health === 0) {
        blockers.push(healBlocker(FIGHTS_COPY.healToJoin));
      } else if (quest.status !== "active") {
        blockers.push(questBlocker(quest, FIGHTS_COPY.inactiveJoin));
      }
    } else if (fight === undefined) {
      if (activity.fight !== undefined) {
        blockers.push(
          fleeBlocker(activity.fight, FIGHTS_COPY.fleeToStart(activity.fight)),
        );
      } else if (quest.status !== "active") {
        blockers.push(questBlocker(quest, FIGHTS_COPY.inactive));
      } else if (taskCount === 0) {
        blockers.push(questBlocker(quest, FIGHTS_COPY.questNoTasks));
      }
    }
  } else if (taskCount === 0) {
    blockers.push({
      text: FIGHTS_COPY.noTasks,
      action: { label: FIGHTS_COPY.openQuests, href: "/quests" },
    });
  }
  if (fight === undefined && activity.health === 0) {
    blockers.push(healBlocker(FIGHTS_COPY.noHealth));
  }
  return {
    fight,
    result,
    taskCount,
    atStake: activity.atStake.filter(({ fightId }) => fightId === fight?.id),
    blockers,
  };
}

function badlandsHref(quest?: QuestId): Route {
  if (quest === undefined) {
    return "/badlands";
  }
  return `/badlands?quest=${quest}`;
}

export type { BlockerAction, FightBlocker, FightView };
export { badlandsHref, fightHref, fightPlace, fightView, healBlocker };
