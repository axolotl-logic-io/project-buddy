import { and, eq, ne } from "drizzle-orm";
import type { Transaction } from "@/server/infrastructure/db/client.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import {
  passageNameKey,
  passages,
} from "@/server/infrastructure/db/tables/passages.ts";
import type { PassageNameConflict } from "@/shared/contracts/passages/passage.ts";
import type { GrimoireId } from "@/shared/domain/ids.ts";
import type { PassageId } from "@/shared/domain/passages/passage.ts";

// Call after checking access and locking the quest for the name change.
async function findPassageNameConflict(
  tx: Transaction,
  questId: GrimoireId,
  name: string,
  except?: PassageId,
): Promise<PassageNameConflict | undefined> {
  let otherPassage: ReturnType<typeof ne> | undefined;
  if (except !== undefined) {
    otherPassage = ne(passages.id, except);
  }
  const [conflict] = await tx
    .select({ grimoireName: quests.name, passageName: passages.name })
    .from(passages)
    .innerJoin(quests, eq(quests.id, passages.questId))
    .where(
      and(
        eq(passages.questId, questId),
        eq(passageNameKey(passages.name), passageNameKey(name)),
        otherPassage,
      ),
    );
  if (conflict !== undefined) {
    return { kind: "name-taken", ...conflict };
  }
  return undefined;
}

export { findPassageNameConflict };
