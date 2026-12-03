import type { BestiaryRow } from "@/fights/bestiary.ts";
import type { QuestFight } from "@/fights/fight.ts";
import { type FightView, fightView } from "@/fights/fight-view.ts";
import { readActivityNow } from "@/health/health-store.ts";
import type { UserId } from "@/ids.ts";
import { getQuest, type Quest } from "@/quests/store.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

interface BadlandsView extends FightView {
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
  let view = fightView(activity, selected);
  if (activity.fight !== undefined) {
    view = fightView(activity);
  } else if (view.fight !== undefined) {
    let { reasons } = view;
    if (reasons.length === 0) {
      reasons = [FIGHTS_COPY.questHasFight];
    }
    view = { ...view, fight: undefined, reasons };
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
    ...view,
    quest: destination,
    questFights,
    withinReach: rows.filter(
      ({ locked, monster }) => !locked && monster.id !== view.fight?.monster.id,
    ),
    fartherOut: rows.filter(({ locked }) => locked),
  };
}

export type { BadlandsView };
export { readBadlands };
