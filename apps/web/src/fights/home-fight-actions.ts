"use server";

import { z } from "zod";
import { requireUser } from "@/auth/current-user.ts";
import type { QuestActionResult } from "@/components/use-quest-action.ts";
import { FIGHT_ID } from "@/fights/home-fight.ts";
import { MONSTER_ID } from "@/fights/monsters.ts";
import { changeHomeFight } from "@/health/health-store.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

const CHANGE = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("start"), monster: MONSTER_ID }),
  z.object({ kind: z.enum(["flee", "undo-flee"]), fight: FIGHT_ID }),
]);

async function changeHomeFightAction(
  request: unknown,
): Promise<QuestActionResult> {
  const change = CHANGE.safeParse(request).data;
  const user = await requireUser();
  if (change === undefined || !(await changeHomeFight(user.id, change))) {
    return { kind: "problem", text: FIGHTS_COPY.unavailable };
  }
  return { kind: "saved" };
}

export { changeHomeFightAction };
