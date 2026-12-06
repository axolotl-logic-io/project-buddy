// "use_case_set_up_list" in use-cases/lists.md, on the server: the pencil
// beside a list's crumb renames the list and keeps its type, and refuses an
// empty, too long or taken name, or a list the user can't reach.

import { describe, expect, test } from "vitest";
import { LIST_WORD_MAX } from "@/lists/list.ts";
import { readLists } from "@/lists/list-store.ts";
import { renameListAction } from "@/lists/rename-list-action.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { twoUsers } from "../test-database/two-users-test-kit.ts";

function form(questId: string, listId: string, name: string): FormData {
  const data = new FormData();
  data.set("questId", questId);
  data.set("listId", listId);
  data.set("name", name);
  return data;
}

async function listsOf(
  userId: Parameters<typeof readLists>[0],
  questId: Parameters<typeof readLists>[1],
): Promise<readonly { readonly name: string; readonly type: string }[]> {
  return (await readLists(userId, questId)).map(({ name, type }) => ({
    name,
    type,
  }));
}

describe("use_case_set_up_list", () => {
  test("the pencil saves a trimmed name and keeps the list's type", async () => {
    const { her, herData } = await twoUsers();
    const quest = await herData.quest();
    const [tasks] = await readLists(her.id, quest.id);
    requireTestCondition(tasks !== undefined, "A new quest has a Tasks list");

    await expect(
      renameListAction(
        { kind: "idle" },
        form(quest.id, tasks.id, "  Chores  "),
      ),
    ).resolves.toStrictEqual({ kind: "saved", name: "Chores" });
    await expect(listsOf(her.id, quest.id)).resolves.toStrictEqual([
      { name: "Chores", type: tasks.type },
      { name: "Ideas", type: "plain" },
    ]);
  });

  test.each([
    ["", LISTS_COPY.rename.needsName],
    ["   ", LISTS_COPY.rename.needsName],
    ["x".repeat(LIST_WORD_MAX + 1), LISTS_COPY.rename.tooLong(LIST_WORD_MAX)],
  ])("refuses the name %j with the reason", async (name, message) => {
    const { her, herData } = await twoUsers();
    const quest = await herData.quest();
    const before = await listsOf(her.id, quest.id);
    const [tasks] = await readLists(her.id, quest.id);
    requireTestCondition(tasks !== undefined, "A new quest has a Tasks list");

    await expect(
      renameListAction({ kind: "idle" }, form(quest.id, tasks.id, name)),
    ).resolves.toStrictEqual({ kind: "invalid", message });
    await expect(listsOf(her.id, quest.id)).resolves.toStrictEqual(before);
  });

  test("refuses a name another list in the quest has", async () => {
    const { her, herData } = await twoUsers();
    const quest = await herData.quest();
    const before = await listsOf(her.id, quest.id);
    const [tasks] = await readLists(her.id, quest.id);
    requireTestCondition(tasks !== undefined, "A new quest has a Tasks list");

    await expect(
      renameListAction({ kind: "idle" }, form(quest.id, tasks.id, " ideas ")),
    ).resolves.toStrictEqual({
      kind: "invalid",
      message: LISTS_COPY.nameTaken({
        questName: quest.name,
        listName: "Ideas",
      }),
    });
    await expect(listsOf(her.id, quest.id)).resolves.toStrictEqual(before);
  });

  test("another user's list stays as it was", async () => {
    const { other, otherData } = await twoUsers();
    const foreign = await otherData.quest();
    const before = await listsOf(other.id, foreign.id);
    const [tasks] = await readLists(other.id, foreign.id);
    requireTestCondition(tasks !== undefined, "A new quest has a Tasks list");

    await renameListAction(
      { kind: "idle" },
      form(foreign.id, tasks.id, "Stolen"),
    ).catch((error: unknown) => error);

    await expect(listsOf(other.id, foreign.id)).resolves.toStrictEqual(before);
  });
});
