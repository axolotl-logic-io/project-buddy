import { describe, expect, test } from "vitest";
import { NO_EVENTS } from "@/experience/experience.ts";
import { readExperience } from "@/experience/experience-store.ts";
import { QUEST_ID } from "@/ids.ts";
import { LIST_ID } from "@/lists/list.ts";
import {
  readListContents,
  readListItemsNow,
  readNextTasks,
  writeListContents,
} from "@/lists/list-item-store.ts";
import { readLists, saveList } from "@/lists/list-store.ts";
import { QUICK_ADD_MAX_LENGTH } from "@/lists/quick-add.ts";
import { listQuickAddQuests, saveQuickAdd } from "@/lists/quick-add-actions.ts";
import { QUEST_NAME } from "@/quests/quest-name.ts";
import { changeQuestStatus } from "@/quests/quest-status-store.ts";
import { createQuest } from "@/quests/store.ts";
import { addDays } from "@/streaks/streaks.ts";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";
import { matching } from "../../support/matchers.mts";
import { addMember } from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { signIn } from "../test-database/session-test-kit.ts";

const DAYS_UNTIL_DEADLINE = 7;

// A new user, signed in, with one quest of the name and its first list.
async function ownerWithQuest(name: string): Promise<{
  readonly owner: Awaited<ReturnType<typeof testUser>>;
  readonly quest: Awaited<ReturnType<typeof createQuest>>;
  readonly listId: Awaited<ReturnType<typeof readLists>>[number]["id"];
}> {
  const owner = await testUser();
  const quest = await createQuest(owner.id, QUEST_NAME.parse(name));
  const [list] = await readLists(owner.id, quest.id);
  if (list === undefined) {
    throw new Error("The starting lists were not saved");
  }
  await signIn(owner);
  return { owner, quest, listId: list.id };
}

describe("Quick Add", () => {
  test("use_case_quick_add", async () => {
    const owner = await testUser();
    await createQuest(owner.id, QUEST_NAME.parse("Pottery"));
    await signIn(owner);
    const [quest] = await listQuickAddQuests();
    const [first, second] = quest?.lists ?? [];
    requireTestCondition(
      quest !== undefined && first !== undefined && second !== undefined,
      "The starting lists were not offered",
    );
    const questId = QUEST_ID.parse(quest.id);
    // The item takes the list's type: a plain item in Ideas, a task in Tasks.
    const ideas = { questId: quest.id, listId: second.id };

    await expect(
      saveQuickAdd({ ...ideas, text: "First thought" }),
    ).resolves.toStrictEqual({
      kind: "saved",
    });
    await expect(
      saveQuickAdd({ questId: quest.id, listId: first.id, text: "Fire" }),
    ).resolves.toStrictEqual({ kind: "saved" });
    // A plain list takes one line only.
    await expect(
      saveQuickAdd({ ...ideas, text: "  Clay\nGlaze  " }),
    ).resolves.toStrictEqual({
      kind: "problem",
      text: QUICK_ADD_COPY.tooLongForList,
    });
    await expect(
      readListItemsNow(owner.id, questId, LIST_ID.parse(second.id)),
    ).resolves.toMatchObject([
      {
        text: "First thought",
        taskNumber: null,
        createdAt: matching.any(Date),
      },
    ]);
    await expect(
      readListItemsNow(owner.id, questId, LIST_ID.parse(first.id)),
    ).resolves.toMatchObject([{ text: "Fire", taskNumber: 1 }]);
  });

  test("use_case_quick_add: a task added checked off counts as checked off, and Undo unchecks it", async () => {
    const { owner, quest, listId } = await ownerWithQuest("Pottery");
    const [, ideas] = await readLists(owner.id, quest.id);
    requireTestCondition(ideas !== undefined, "The Ideas list was not saved");

    await expect(
      saveQuickAdd({
        questId: quest.id,
        listId,
        text: "Wedge the clay",
        checkedOff: true,
      }),
    ).resolves.toStrictEqual({ kind: "saved" });
    // Only a task is checked off: an idea is added as it is.
    await expect(
      saveQuickAdd({
        questId: quest.id,
        listId: ideas.id,
        text: "Try a celadon glaze",
        checkedOff: true,
      }),
    ).resolves.toStrictEqual({ kind: "saved" });

    await expect(
      readListItemsNow(owner.id, quest.id, listId),
    ).resolves.toMatchObject([
      { text: "Wedge the clay", taskNumber: 1, checkedOff: true },
    ]);
    await expect(
      readListItemsNow(owner.id, quest.id, ideas.id),
    ).resolves.toMatchObject([
      { text: "Try a celadon glaze", checkedOff: false },
    ]);
    await expect(readNextTasks(owner.id, quest.id, 1)).resolves.toStrictEqual(
      [],
    );
    expect((await readExperience(owner.id)).counts).toStrictEqual({
      ...NO_EVENTS,
      adding: 2,
      "checking-off": 1,
    });

    // The check-off is the list's last change, which Undo takes back.
    const contents = await readListContents(owner.id, quest.id, listId);
    requireTestCondition(contents !== undefined, "The list was not read");

    await expect(
      writeListContents(owner.id, quest.id, listId, {
        kind: "undo",
        version: contents.version,
      }),
    ).resolves.toMatchObject({
      result: "saved",
      list: { listItems: [{ text: "Wedge the clay", checkedOff: false }] },
    });
    expect((await readExperience(owner.id)).counts).toStrictEqual({
      ...NO_EVENTS,
      adding: 2,
    });
  });

  test("use_case_quick_add: Completed and Abandoned quests aren't offered or saved to", async () => {
    const { owner, quest: active } = await ownerWithQuest("Pottery");
    const data = testData(owner);
    const [completed, abandoned] = await Promise.all([
      data.quest("Finished mugs"),
      data.quest("Dropped kiln"),
    ]);
    await Promise.all([
      changeQuestStatus(owner.id, {
        questId: completed.id,
        fromStatus: "active",
        toStatus: "completed",
        revision: 0,
      }),
      changeQuestStatus(owner.id, {
        questId: abandoned.id,
        fromStatus: "active",
        toStatus: "abandoned",
        revision: 0,
      }),
    ]);

    expect((await listQuickAddQuests()).map(({ id }) => id)).toStrictEqual([
      active.id,
    ]);

    // Saving to a closed quest is refused, and its list stays empty.
    async function trySaving(closed: typeof completed): Promise<unknown> {
      const [list] = await readLists(owner.id, closed.id);
      if (list === undefined) {
        throw new Error("The closed quest kept no lists");
      }
      const result = await saveQuickAdd({
        questId: closed.id,
        listId: list.id,
        text: "Too late",
      });
      return [result, await readListItemsNow(owner.id, closed.id, list.id)];
    }
    const refused = [
      { kind: "problem", text: QUICK_ADD_COPY.listUnavailable },
      [],
    ];

    await expect(
      Promise.all([completed, abandoned].map(trySaving)),
    ).resolves.toStrictEqual([refused, refused]);
  });

  test("use_case_quick_add: empty or over-long text is refused with its reason", async () => {
    const { owner, quest } = await ownerWithQuest("Pottery");
    const notes = await saveList(owner.id, quest.id, {
      name: "Notes",
      type: "quick-note",
    });
    requireTestCondition(
      notes !== undefined && notes !== "invalid-text",
      "The notes list was not saved",
    );
    const listId = notes.id;
    const target = { questId: quest.id, listId };

    await expect(
      saveQuickAdd({ ...target, text: " \n\t " }),
    ).resolves.toStrictEqual({
      kind: "problem",
      text: QUICK_ADD_COPY.problem("empty"),
    });
    await expect(
      saveQuickAdd({
        ...target,
        text: "a".repeat(QUICK_ADD_MAX_LENGTH + 1),
      }),
    ).resolves.toStrictEqual({
      kind: "problem",
      text: QUICK_ADD_COPY.problem("too-long"),
    });
    await expect(
      readListItemsNow(owner.id, quest.id, listId),
    ).resolves.toStrictEqual([]);

    const longest = "a".repeat(QUICK_ADD_MAX_LENGTH);

    await expect(
      saveQuickAdd({ ...target, text: `  ${longest}  ` }),
    ).resolves.toStrictEqual({
      kind: "saved",
    });
    await expect(
      readListItemsNow(owner.id, quest.id, listId),
    ).resolves.toMatchObject([{ text: longest }]);
  });

  test("use_case_quick_add: a member is offered the shared quest and saves to it", async () => {
    const [{ owner, quest, listId }, member] = await Promise.all([
      ownerWithQuest("Shared studio"),
      testUser(),
    ]);
    await addMember(owner, quest.id, member);
    await signIn(member);

    await expect(listQuickAddQuests()).resolves.toMatchObject([
      { id: quest.id, sharing: { kind: "joined" } },
    ]);
    await expect(
      saveQuickAdd({ questId: quest.id, listId, text: "Buy glaze" }),
    ).resolves.toStrictEqual({ kind: "saved" });
    await expect(
      readListItemsNow(owner.id, quest.id, listId),
    ).resolves.toMatchObject([{ text: "Buy glaze" }]);
  });

  test("use_case_quick_add: a date in a Dates list keeps the day chosen, or today", async () => {
    const { owner, quest } = await ownerWithQuest("Thesis");
    const deadlines = await saveList(owner.id, quest.id, {
      name: "Deadlines",
      type: "date",
    });
    requireTestCondition(
      deadlines !== undefined && deadlines !== "invalid-text",
      "The Dates list was not saved",
    );
    const [offered] = await listQuickAddQuests();

    expect(offered?.lists).toContainEqual({
      id: deadlines.id,
      name: "Deadlines",
      type: "date",
    });

    requireTestCondition(offered !== undefined, "The quest was not offered");
    const { today } = offered;
    const deadline = addDays(today, DAYS_UNTIL_DEADLINE);
    const target = { questId: quest.id, listId: deadlines.id };

    await expect(
      saveQuickAdd({
        ...target,
        text: "Grant deadline",
        day: deadline,
      }),
    ).resolves.toStrictEqual({ kind: "saved" });
    await expect(
      saveQuickAdd({ ...target, text: "Advisor check-in" }),
    ).resolves.toStrictEqual({
      kind: "saved",
    });
    // A date takes one line only.
    await expect(
      saveQuickAdd({ ...target, text: "Two\nlines", day: deadline }),
    ).resolves.toStrictEqual({
      kind: "problem",
      text: QUICK_ADD_COPY.tooLongForList,
    });
    await expect(
      readListItemsNow(owner.id, quest.id, deadlines.id),
    ).resolves.toMatchObject([
      { text: "Advisor check-in", day: today },
      { text: "Grant deadline", day: deadline },
    ]);
  });
});
