import type { BestiaryRow } from "@/fights/bestiary.ts";
import type { FightInProgress, QuestFight } from "@/fights/fight.ts";
import { type FightView, fightView } from "@/fights/fight-view.ts";
import { readActivityNow } from "@/health/health-store.ts";
import type { UserId } from "@/ids.ts";
import { getQuest, type Quest } from "@/quests/store.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

interface BadlandsView
  extends Pick<FightView, "taskCount" | "reasons" | "expired"> {
  readonly fight: FightInProgress | undefined;
  readonly quest: Pick<Quest, "id" | "name"> | undefined;
  readonly questFights: readonly QuestFight[];
  readonly withinReach: readonly BestiaryRow[];
  readonly fartherOut: readonly BestiaryRow[];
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
  let { reasons } = scoped;
  const { taskCount, expired } = scoped;
  if (
    fight === undefined &&
    scoped.fight !== undefined &&
    reasons.length === 0
  ) {
    reasons = [FIGHTS_COPY.questHasFight];
  }
  const { rows } = activity.bestiary;
  let destination: BadlandsView["quest"];
  let questFights: readonly QuestFight[] = [];
  if (activity.fight === undefined && activity.health > 0) {
    ({ questFights } = activity);
  }
  if (selected !== undefined) {
    destination = { id: selected.id, name: selected.name };
  }
  return {
    fight,
    taskCount,
    expired,
    reasons,
    quest: destination,
    questFights,
    withinReach: rows.filter(({ locked }) => !locked),
    fartherOut: rows.filter(({ locked }) => locked),
  };
}

export type { BadlandsView };
export { readBadlands };
