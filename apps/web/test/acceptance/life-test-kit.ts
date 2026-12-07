// The user's own Life, as Quests lists it, for the acceptance tests that
// start in it.
import type { UserId } from "@/ids.ts";
import { listQuests, type Quest } from "@/quests/store.ts";
import { requireTestCondition } from "../support/test-condition.ts";

// The user's own Life, which signing in or ensureLife has made: not one
// they joined.
async function ownLife(user: UserId): Promise<Quest> {
  const life = (await listQuests(user)).find(
    (quest) => quest.life && quest.sharing.kind !== "joined",
  );
  requireTestCondition(life !== undefined, "The user has no Life");
  return life;
}

export { ownLife };
