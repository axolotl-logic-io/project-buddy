// "use_case_home_tasks" in use-cases/home.md, against the test database:
// Home reads the open one-off tasks of each Active quest open to the user,
// and nothing of anyone else's.

import { describe, expect, test } from "vitest";
import type { User } from "@/accounts/users-store.ts";
import type { ListId } from "@/lists/list.ts";
import {
  type ListItem,
  readListItemsNow,
  writeListContents,
} from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import { changeQuestStatus } from "@/quests/quest-status-store.ts";
import type { Quest } from "@/quests/store.ts";
import { readTaskQuests } from "@/tasks/task-store.ts";
import { addMember } from "../../support/quests/quest-members-test-kit.ts";
import { testDatabaseTime } from "../../support/test-database/clock-test-kit.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";

// Adds a list item to the end of the quest's first list, Tasks, or its
// second, Ideas, and gives back the item and its list's id.
async function add(
  owner: User,
  quest: Quest,
  place: 0 | 1,
  text: string,
): Promise<ListItem & { readonly listId: ListId }> {
  const list = (await readLists(owner.id, quest.id))[place];
  if (list === undefined) {
    throw new Error("The starting lists were not saved");
  }
  await writeListContents(owner.id, quest.id, list.id, { kind: "add", text });
  const item = (await readListItemsNow(owner.id, quest.id, list.id)).at(-1);
  if (item === undefined) {
    throw new Error("The list item was not saved");
  }
  return { ...item, listId: list.id };
}

describe("use_case_home_tasks", () => {
  test("reads each Active quest's open one-off tasks for Home in list order", async () => {
    const owner = await testUser();
    const errands = await testData(owner).quest(
      "Errands",
      await testDatabaseTime(-2),
    );
    const garden = await testData(owner).quest(
      "Garden",
      await testDatabaseTime(-1),
    );
    // Added one after the other, so they keep this order in the list.
    const post = await add(owner, errands, 0, "Post the parcel");
    const bank = await add(owner, errands, 0, "Call the bank");
    const stretch = await add(owner, errands, 0, "Stretch");
    const seeds = await add(owner, garden, 0, "Order seeds");
    // Ideas are plain list items, not tasks.
    await add(owner, garden, 1, "A pond");
    const { listId } = post;
    await Promise.all([
      writeListContents(owner.id, errands.id, listId, {
        kind: "recurring",
        id: stretch.id,
        cadence: "daily",
      }),
      // Checked off: it stays in its list but leaves Home.
      writeListContents(owner.id, errands.id, listId, {
        kind: "check",
        id: bank.id,
        checkedOff: true,
      }),
    ]);

    await expect(readTaskQuests(owner.id)).resolves.toStrictEqual([
      {
        quest: { id: errands.id, name: "Errands" },
        tasks: [{ id: post.id, listId, text: "Post the parcel" }],
      },
      {
        quest: { id: garden.id, name: "Garden" },
        tasks: [{ id: seeds.id, listId: seeds.listId, text: "Order seeds" }],
      },
    ]);
  });

  test("a member reads the shared quest's tasks; a stranger and a closed quest show none", async () => {
    const owner = await testUser();
    const [member, stranger] = [await testUser(), await testUser()];
    const quest = await testData(owner).quest("Move house");
    await add(owner, quest, 0, "Pack the books");
    await addMember(owner, quest.id, member);

    const [read] = await readTaskQuests(owner.id);

    expect(read?.tasks).toMatchObject([{ text: "Pack the books" }]);
    await expect(readTaskQuests(member.id)).resolves.toStrictEqual([read]);
    await expect(readTaskQuests(stranger.id)).resolves.toStrictEqual([]);

    await changeQuestStatus(owner.id, {
      questId: quest.id,
      fromStatus: "active",
      toStatus: "completed",
      revision: quest.statusRevision,
    });

    await expect(readTaskQuests(owner.id)).resolves.toStrictEqual([]);
  });
});
