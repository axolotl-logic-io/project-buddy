import { and, eq, ne } from "drizzle-orm";
import type { Transaction } from "@/db/client.ts";
import { listNameKey, lists } from "@/db/tables/lists.ts";
import { quests } from "@/db/tables/quests.ts";
import type { QuestId } from "@/ids.ts";
import type { ListId } from "./list.ts";

interface ListNameConflict {
  readonly kind: "name-taken";
  readonly questName: string;
  readonly listName: string;
}

// Call after checking access and locking the quest for the name change.
async function findListNameConflict(
  tx: Transaction,
  questId: QuestId,
  name: string,
  except?: ListId,
): Promise<ListNameConflict | undefined> {
  let otherList: ReturnType<typeof ne> | undefined;
  if (except !== undefined) {
    otherList = ne(lists.id, except);
  }
  const [conflict] = await tx
    .select({ questName: quests.name, listName: lists.name })
    .from(lists)
    .innerJoin(quests, eq(quests.id, lists.questId))
    .where(
      and(
        eq(lists.questId, questId),
        eq(listNameKey(lists.name), listNameKey(name)),
        otherList,
      ),
    );
  if (conflict !== undefined) {
    return { kind: "name-taken", ...conflict };
  }
  return undefined;
}

export type { ListNameConflict };
export { findListNameConflict };
