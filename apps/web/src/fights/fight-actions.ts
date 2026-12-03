"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/auth/current-user.ts";
import type { QuestActionResult } from "@/components/use-quest-action.ts";
import { FIGHT_ID } from "@/fights/fight.ts";
import { MONSTER_ID } from "@/fights/monsters.ts";
import { changeFight } from "@/health/health-store.ts";
import { QUEST_ID } from "@/ids.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

const CHANGE = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("start"),
    monster: MONSTER_ID,
    quest: QUEST_ID.optional(),
  }),
  z.object({
    kind: z.enum(["join", "flee", "undo-flee"]),
    fight: FIGHT_ID,
    quest: QUEST_ID.optional(),
  }),
]);

async function changeFightAction(request: unknown): Promise<QuestActionResult> {
  const change = CHANGE.safeParse(request).data;
  const user = await requireUser();
  if (change === undefined || !(await changeFight(user.id, change))) {
    return { kind: "problem", text: FIGHTS_COPY.unavailable };
  }
  if (change.kind === "start" && change.quest !== undefined) {
    redirect(`/quests/${change.quest}?panel=fight`);
  }
  return { kind: "saved" };
}

export { changeFightAction };
