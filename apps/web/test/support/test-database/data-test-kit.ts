import { and, eq } from "drizzle-orm";
import { questOwnedBy } from "@/accounts/owner-scope.ts";
import type { User } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { quests } from "@/db/tables/quests.ts";
import type { UserId } from "@/ids.ts";
import {
  type ListItem,
  readListItemsNow,
  writeListContents,
} from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import { QUEST_NAME } from "@/quests/quest-name.ts";
import { createQuest, type Quest } from "@/quests/store.ts";

import type { Cadence } from "@/streaks/streaks.ts";

interface TestData {
  readonly quest: (name?: string, createdAt?: Date) => Promise<Quest>;
  // A task at the end of the quest's Tasks list.
  readonly task: (
    quest: Quest,
    text: string,
    cadence?: Cadence,
  ) => Promise<ListItem>;
}

async function testQuest(
  owner: UserId,
  name: string,
  createdAt: Date | undefined,
): Promise<Quest> {
  const quest = await createQuest(owner, QUEST_NAME.parse(name));
  if (createdAt === undefined) {
    return quest;
  }
  await getDb()
    .update(quests)
    .set({ createdAt })
    .where(and(eq(quests.id, quest.id), questOwnedBy(owner)));
  return { ...quest, createdAt };
}

async function writeAndReadList(
  ...[user, questId, listId, change]: Parameters<typeof writeListContents>
): Promise<
  Awaited<ReturnType<typeof writeListContents>> & {
    readonly list?: {
      readonly version: number;
      readonly listItems: readonly ListItem[];
    };
  }
> {
  const written = await writeListContents(user, questId, listId, change);
  if (written.result !== "saved") {
    return written;
  }
  const listItems = await readListItemsNow(user, questId, listId);
  return { ...written, list: { version: written.version, listItems } };
}

async function testTask(
  owner: UserId,
  quest: Quest,
  text: string,
  cadence?: Cadence,
): Promise<ListItem> {
  const [tasks] = await readLists(owner, quest.id);
  if (tasks === undefined) {
    throw new Error("The quest has no Tasks list");
  }
  const { list } = await writeAndReadList(owner, quest.id, tasks.id, {
    kind: "add",
    text,
    cadence,
  });
  const task = list?.listItems.at(-1);
  if (task === undefined) {
    throw new Error("The task was not saved");
  }
  return task;
}

function testData(user: User): TestData {
  return {
    quest: (name?: string, createdAt?: Date): Promise<Quest> =>
      testQuest(user.id, name ?? "Test quest", createdAt),
    task: (quest: Quest, text: string, cadence?: Cadence): Promise<ListItem> =>
      testTask(user.id, quest, text, cadence),
  };
}

export type { TestData };
export { testData, writeAndReadList };
