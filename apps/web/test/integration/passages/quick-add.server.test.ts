import { describe, expect, test } from "vitest";
import {
  listQuickAddGrimoires,
  saveQuickAdd,
} from "@/actions/passages/quick-add-actions.ts";
import {
  readGrimoirePassage,
  readPassages,
} from "@/server/reads/passages/passage-reads.ts";
import { readSpellsNow } from "@/server/reads/passages/spell-reads.ts";
import { readExperience } from "@/server/writes/experience/experience-store.ts";
import { changeGrimoireStatus } from "@/server/writes/grimoires/store.ts";
import { savePassage } from "@/server/writes/passages/passage-store.ts";
import type { Grimoire } from "@/shared/contracts/grimoires/grimoire.ts";
import { NO_EVENTS } from "@/shared/domain/experience/experience.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { QUICK_ADD_MAX_LENGTH } from "@/shared/domain/passages/quick-add.ts";
import { addDays } from "@/shared/domain/streaks/streaks.ts";
import { QUICK_ADD_COPY } from "@/shared/presentation/copy/quick-add.ts";
import { addMember } from "../../support/grimoires/grimoire-members-test-kit.ts";
import { matching } from "../../support/matchers.mts";
import { requireTestCondition } from "../../support/test-condition.ts";
import {
  testData,
  writeAndReadPassage,
} from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";
import { signIn } from "../test-database/session-test-kit.ts";

const DAYS_UNTIL_DEADLINE = 7;

// A new user, signed in, with one quest of the name and its first list.
async function ownerWithGrimoire(name: string): Promise<{
  readonly owner: Awaited<ReturnType<typeof testUser>>;
  readonly quest: Grimoire;
  readonly listId: Awaited<ReturnType<typeof readPassages>>[number]["id"];
}> {
  const owner = await testUser();
  const quest = await testData(owner).quest(name);
  const [list] = await readPassages(owner.id, quest.id);
  requireTestCondition(list !== undefined, "The quest has no Tasks scroll");
  await signIn(owner);
  return { owner, quest, listId: list.id };
}

describe("Quick Add", () => {
  test("a saved item expires the cached list for quest members", async () => {
    const { owner, quest, listId } = await ownerWithGrimoire("Pottery");
    const member = await testUser();
    await addMember(owner, quest.id, member);

    await expect(
      writeExpiresRead(
        () => readSpellsNow(member.id, quest.id, listId),
        () =>
          saveQuickAdd({ questId: quest.id, listId, text: "Wedge the clay" }),
      ),
    ).resolves.toBe(true);
    await expect(
      readSpellsNow(member.id, quest.id, listId),
    ).resolves.toMatchObject([{ text: "Wedge the clay" }]);
  });

  test("use_case_quick_add", async () => {
    const { owner, quest } = await ownerWithGrimoire("Pottery");
    const [offered] = await listQuickAddGrimoires();
    const ideas = offered?.passages.find(({ name }) => name === "Ideas");
    requireTestCondition(ideas !== undefined, "Ideas was not offered");

    expect(offered).toMatchObject({
      id: quest.id,
      passages: [
        { name: "Tasks", type: "task" },
        { name: "Ideas", type: "plain" },
      ],
    });

    await expect(
      saveQuickAdd({
        questId: quest.id,
        listId: ideas.id,
        text: "Clay\nGlaze",
      }),
    ).resolves.toStrictEqual({
      kind: "problem",
      text: QUICK_ADD_COPY.tooLongForPassage,
    });
    await expect(
      readSpellsNow(owner.id, quest.id, PASSAGE_ID.parse(ideas.id)),
    ).resolves.toStrictEqual([]);
  });

  test("use_case_quick_add: a task added checked off counts as checked off, and Undo unchecks it", async () => {
    const { owner, quest, listId } = await ownerWithGrimoire("Pottery");
    const [, ideas] = await readPassages(owner.id, quest.id);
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
      readSpellsNow(owner.id, quest.id, listId),
    ).resolves.toMatchObject([
      { text: "Wedge the clay", taskNumber: 1, checkedOff: true },
    ]);
    await expect(
      readSpellsNow(owner.id, quest.id, ideas.id),
    ).resolves.toMatchObject([
      {
        text: "Try a celadon glaze",
        taskNumber: null,
        checkedOff: false,
        createdAt: matching.any(Date),
      },
    ]);
    expect((await readExperience(owner.id)).counts).toStrictEqual({
      ...NO_EVENTS,
      adding: 2,
      "checking-off": 1,
    });

    // The check-off is the list's last change, which Undo takes back.
    const contents = await readGrimoirePassage(owner.id, quest.id, listId);
    requireTestCondition(contents !== undefined, "The list was not read");

    await expect(
      writeAndReadPassage(owner.id, quest.id, listId, {
        kind: "undo",
        version: contents.version,
      }),
    ).resolves.toMatchObject({
      result: "saved",
      list: { spells: [{ text: "Wedge the clay", checkedOff: false }] },
    });
    expect((await readExperience(owner.id)).counts).toStrictEqual({
      ...NO_EVENTS,
      adding: 2,
    });
  });

  test("use_case_quick_add: deleted quests stay out of Quick Add", async () => {
    const { owner, quest: active } = await ownerWithGrimoire("Pottery");
    const deleted = await testData(owner).quest("Old mugs");
    await changeGrimoireStatus(owner.id, deleted.id, "deleted");

    expect((await listQuickAddGrimoires()).map(({ id }) => id)).toStrictEqual([
      active.id,
    ]);

    const [list] = await readPassages(owner.id, deleted.id);
    requireTestCondition(
      list !== undefined,
      "The deleted quest kept its scroll",
    );

    await expect(
      saveQuickAdd({
        questId: deleted.id,
        listId: list.id,
        text: "Too late",
      }),
    ).resolves.toStrictEqual({
      kind: "problem",
      text: QUICK_ADD_COPY.passageUnavailable,
    });
    await expect(
      readSpellsNow(owner.id, deleted.id, list.id),
    ).resolves.toStrictEqual([]);
  });

  test("use_case_quick_add: empty or over-long text is refused with its reason", async () => {
    const { owner, quest } = await ownerWithGrimoire("Pottery");
    const notes = await savePassage(owner.id, quest.id, {
      name: "Notes",
      type: "quick-note",
    });
    requireTestCondition(
      typeof notes === "object" && "id" in notes,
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
      readSpellsNow(owner.id, quest.id, listId),
    ).resolves.toStrictEqual([]);

    const longest = "a".repeat(QUICK_ADD_MAX_LENGTH);

    await expect(
      saveQuickAdd({ ...target, text: `  ${longest}  ` }),
    ).resolves.toStrictEqual({
      kind: "saved",
    });
    await expect(
      readSpellsNow(owner.id, quest.id, listId),
    ).resolves.toMatchObject([{ text: longest }]);
  });

  test("use_case_quick_add: a member is offered the shared quest and saves to it", async () => {
    const [{ owner, quest, listId }, member] = await Promise.all([
      ownerWithGrimoire("Shared studio"),
      testUser(),
    ]);
    await addMember(owner, quest.id, member);
    await signIn(member);

    await expect(listQuickAddGrimoires()).resolves.toMatchObject([
      { id: quest.id, sharing: { kind: "joined" } },
    ]);
    await expect(
      saveQuickAdd({ questId: quest.id, listId, text: "Buy glaze" }),
    ).resolves.toStrictEqual({ kind: "saved" });
    await expect(
      readSpellsNow(owner.id, quest.id, listId),
    ).resolves.toMatchObject([
      { text: "Buy glaze", taskNumber: 1, checkedOff: false },
    ]);
  });

  test("use_case_quick_add: a date in a Dates list keeps the day chosen, or today", async () => {
    const { owner, quest } = await ownerWithGrimoire("Thesis");
    const deadlines = await savePassage(owner.id, quest.id, {
      name: "Deadlines",
      type: "date",
    });
    requireTestCondition(
      typeof deadlines === "object" && "id" in deadlines,
      "The Dates list was not saved",
    );
    const [offered] = await listQuickAddGrimoires();

    expect(offered?.passages).toContainEqual({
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
      text: QUICK_ADD_COPY.tooLongForPassage,
    });
    await expect(
      readSpellsNow(owner.id, quest.id, deadlines.id),
    ).resolves.toMatchObject([
      { text: "Advisor check-in", day: today },
      { text: "Grant deadline", day: deadline },
    ]);
  });
});
