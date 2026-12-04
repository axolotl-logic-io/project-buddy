"use server";

import { z } from "zod";
import { currentUser } from "@/auth/current-user.ts";
import { systemNow } from "@/clock.ts";
import { readSprintWords } from "@/essays/sprint-word-store.ts";
import { QUEST_ID, USER_ID } from "@/ids.ts";
import { GLOBAL_START_MS } from "@/timer/schedule.ts";
import { FOLLOWED_TIMERS, type SprintWords } from "@/timer/sprints.ts";

const REQUEST = z.object({
  account: USER_ID,
  questId: QUEST_ID.optional(),
  timers: FOLLOWED_TIMERS,
});

async function readSprintWordsAction(
  request: unknown,
): Promise<SprintWords | undefined> {
  const input = REQUEST.safeParse(request).data;
  const user = await currentUser();
  if (input === undefined || user?.id !== input.account) {
    return undefined;
  }
  if (
    input.questId === undefined &&
    input.timers.some(({ schedule }) => schedule.startMs !== GLOBAL_START_MS)
  ) {
    return undefined;
  }
  return readSprintWords(user.id, input.questId, input.timers, systemNow());
}

export { readSprintWordsAction };
