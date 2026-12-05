import { circleStart } from "@/experience/experience.ts";
import type { BestiaryRow } from "@/fights/bestiary.ts";
import type { FightInProgress, QuestFight } from "@/fights/fight.ts";
import {
  type FightBlocker,
  type FightView,
  fightView,
  healBlocker,
} from "@/fights/fight-view.ts";
import { readActivityNow } from "@/health/health-store.ts";
import type { UserId } from "@/ids.ts";
import { getQuest, type Quest } from "@/quests/store.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

// A quest fight the user could join: the tasks it covers in its quest, and
// what stops them joining it now.
interface JoinableFight {
  readonly fight: QuestFight;
  readonly taskCount: number;
  readonly blockers: readonly FightBlocker[];
}

// A monster a higher circle unlocks, and the experience still to gain.
interface LockedMonster {
  readonly row: BestiaryRow;
  readonly experienceToGo: number;
}

interface BadlandsView
  extends Pick<FightView, "taskCount" | "blockers" | "result"> {
  readonly fight: FightInProgress | undefined;
  readonly quest: Pick<Quest, "id" | "name"> | undefined;
  readonly questFights: readonly JoinableFight[];
  readonly withinReach: readonly BestiaryRow[];
  readonly fartherOut: readonly LockedMonster[];
}

async function readBadlands(
  user: UserId,
  questId: string | string[] | undefined,
): Promise<BadlandsView> {
  let questRead: Promise<Quest | undefined> | undefined;
  if (typeof questId === "string") {
    questRead = getQuest(user, questId);
  }
  const [activity, selected] = await Promise.all([
    readActivityNow(user),
    questRead,
  ]);
  const { fight } = activity;
  const scoped = fightView(activity, selected);
  let { blockers } = scoped;
  const { taskCount, result } = scoped;
  if (
    fight === undefined &&
    scoped.fight !== undefined &&
    blockers.length === 0
  ) {
    blockers = [{ text: FIGHTS_COPY.questHasFight, action: undefined }];
  }
  const { rows } = activity.bestiary;
  let destination: BadlandsView["quest"];
  let questFights: readonly JoinableFight[] = [];
  if (fight === undefined) {
    let joinBlockers: readonly FightBlocker[] = [];
    if (activity.health === 0) {
      joinBlockers = [healBlocker(FIGHTS_COPY.healToJoin)];
    }
    questFights = activity.questFights.map((each) => ({
      fight: each,
      taskCount: activity.questFightTasks.get(each.quest.id) ?? 0,
      blockers: joinBlockers,
    }));
  }
  if (selected !== undefined) {
    destination = { id: selected.id, name: selected.name };
  }
  const { experience } = activity.experience;
  return {
    fight,
    taskCount,
    result,
    blockers,
    quest: destination,
    questFights,
    withinReach: rows.filter(({ locked }) => !locked),
    fartherOut: rows
      .filter(({ locked }) => locked)
      .map((row) => ({
        row,
        experienceToGo: Math.max(
          0,
          circleStart(row.monster.circle) - experience,
        ),
      })),
  };
}

export type { BadlandsView, JoinableFight, LockedMonster };
export { readBadlands };
