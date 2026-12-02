import { and, eq, sql } from "drizzle-orm";
import { questOpenTo } from "@/accounts/owner-scope.ts";
import { lockAccountForWrite } from "@/accounts/users-store.ts";
import { inTransaction, type Transaction } from "@/db/client.ts";
import { expireReads } from "@/db/read-cache.ts";
import { quests } from "@/db/tables/quests.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import { recordEvents, takeBackEvents } from "@/experience/experience-store.ts";
import { closeQuestFight } from "@/health/health-store.ts";
import type { QuestId, UserId } from "@/ids.ts";
import type { StatusChange } from "@/quests/quest-status.ts";

// Every status writer locks the quest, so a stale form or Undo cannot
// overwrite a later change, even when two requests arrive together.
async function lockedQuest(
  tx: Transaction,
  user: UserId,
  id: QuestId,
): Promise<
  | { status: string; statusRevision: number; name: string; life: boolean }
  | undefined
> {
  const [quest] = await tx
    .select({
      status: quests.status,
      statusRevision: quests.statusRevision,
      name: quests.name,
      life: quests.life,
    })
    .from(quests)
    .where(and(eq(quests.id, id), questOpenTo(user)))
    .for("update");
  return quest;
}
// Saves the change on the locked quest. Completing it gains the user a
// point, and reopening a completed quest takes that point back.
async function saveStatus(
  tx: Transaction,
  user: UserId,
  change: StatusChange,
): Promise<void> {
  await tx
    .update(quests)
    .set({
      status: change.toStatus,
      statusRevision: sql`${quests.statusRevision} + 1`,
    })
    .where(and(eq(quests.id, change.questId), questOpenTo(user)));
  if (change.toStatus === "completed") {
    await recordEvents(
      tx,
      { user, questId: change.questId },
      "completing-quests",
      [change.questId],
    );
  } else if (change.fromStatus === "completed") {
    await takeBackEvents(tx, "completing-quests", change.questId, [
      change.questId,
    ]);
  }
}

// A change the owner or a member asked for. The revision is the one shown
// in the UI, never a blind overwrite. Undefined includes stale, foreign and
// already-set, and Life, which stays Active.
async function changeQuestStatus(
  user: UserId,
  change: StatusChange,
): Promise<StatusChange | undefined> {
  const changed = await withAppErrors("change quest status", () =>
    inTransaction(async (tx) => {
      if (!(await lockAccountForWrite(tx, user))) {
        return;
      }
      const quest = await lockedQuest(tx, user, change.questId);
      if (
        quest === undefined ||
        quest.statusRevision !== change.revision ||
        quest.status !== change.fromStatus ||
        quest.status === change.toStatus ||
        quest.life
      ) {
        return;
      }
      await saveStatus(tx, user, change);
      if (change.toStatus !== "active") {
        await closeQuestFight(tx, user, change.questId);
      }
      return { ...change, revision: change.revision + 1 };
    }),
  );
  if (changed !== undefined) {
    expireReads({ accounts: [user], quests: [change.questId] });
  }
  return changed;
}

export { changeQuestStatus };
