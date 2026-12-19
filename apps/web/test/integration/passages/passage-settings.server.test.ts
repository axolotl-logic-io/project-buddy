import { describe, expect, test } from "vitest";
import { savePassageAction } from "@/actions/passages/passage-actions.ts";
import { changeSpellAction } from "@/actions/passages/spell-actions.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import { readSpellsNow } from "@/server/reads/passages/spell-reads.ts";
import { readExperience } from "@/server/writes/experience/experience-store.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { matching } from "../../support/matchers.mts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { formOf } from "../test-database/form-test-kit.ts";
import { signIn } from "../test-database/session-test-kit.ts";
import { twoUsers } from "../test-database/two-users-test-kit.ts";

describe("list settings", () => {
  test("use_case_set_up_passage", async () => {
    const { her: owner, herData: data, other: stranger } = await twoUsers();
    const { id: questId } = await data.quest("Workshop");
    const fields = {
      questId,
      name: "Plans",
      type: "task",
    };

    const invalid = await savePassageAction(
      {},
      formOf({ ...fields, name: " " }),
    );

    expect(invalid.error).toContain("name");

    const { type: draftType } = invalid.draft ?? {};

    expect(draftType).toBe("task");
    expect(
      (await readPassages(owner.id, questId)).map(({ name }) => name),
    ).toStrictEqual(["Tasks", "Ideas"]);

    await expect(savePassageAction({}, formOf(fields))).resolves.toStrictEqual({
      saved: true,
    });

    const passages = await readPassages(owner.id, questId);
    const added = passages.at(-1);
    requireTestCondition(added !== undefined, "The new list was not listed");

    expect(passages.map(({ name }) => name)).toStrictEqual([
      "Tasks",
      "Ideas",
      "Plans",
    ]);
    expect(added).toMatchObject({ type: "task" });

    const edit = formOf({
      ...fields,
      name: "  Sketches  ",
      type: "plain",
      listId: added.id,
    });

    await expect(savePassageAction({}, edit)).resolves.toStrictEqual({
      saved: true,
    });
    expect((await readPassages(owner.id, questId)).at(-1)).toMatchObject({
      id: added.id,
      name: "Sketches",
      type: "plain",
    });

    await signIn(stranger);

    expect((await savePassageAction({}, edit)).error).toBe(
      "This passage is unavailable.",
    );
    await expect(readPassages(stranger.id, questId)).resolves.toStrictEqual([]);
  });

  test("use_case_passage_kinds", async () => {
    const owner = await testUser();
    const { id: questId } = await testData(owner).quest("Garden");
    const [tasks, ideas] = await readPassages(owner.id, questId);
    requireTestCondition(
      tasks !== undefined && ideas !== undefined,
      "The starting lists were not saved",
    );
    await signIn(owner);
    function settings(list: Passage, type: string): Record<string, string> {
      return {
        questId,
        listId: list.id,
        name: list.name,
        type,
      };
    }

    // An item added to a plain list has no task number.
    await expect(
      changeSpellAction({
        questId,
        listId: ideas.id,
        change: { kind: "add", text: "Plant basil" },
      }),
    ).resolves.toMatchObject({ kind: "saved" });

    const [added] = await readSpellsNow(owner.id, questId, ideas.id);
    requireTestCondition(added !== undefined, "The list item was not saved");

    expect(added.taskNumber).toBeNull();

    const { id } = added;

    // Moving it to a task list makes it a task.
    await expect(
      changeSpellAction({
        questId,
        listId: ideas.id,
        change: { kind: "move", id, destination: tasks.id },
      }),
    ).resolves.toMatchObject({ kind: "saved" });
    await expect(
      readSpellsNow(owner.id, questId, ideas.id),
    ).resolves.toStrictEqual([]);
    expect((await readSpellsNow(owner.id, questId, tasks.id))[0]).toMatchObject(
      {
        id,
        taskNumber: 1,
        text: "Plant basil",
      },
    );
    await expect(
      changeSpellAction({
        questId,
        listId: tasks.id,
        change: { kind: "check", id, checkedOff: true },
      }),
    ).resolves.toMatchObject({ kind: "saved" });

    const addingAndCheckingOff = 4;

    expect((await readExperience(owner.id)).experience).toBe(
      addingAndCheckingOff,
    );

    // Changing the list's type converts its items and takes back the
    // check-off's experience.
    await expect(
      savePassageAction({}, formOf(settings(tasks, "quick-note"))),
    ).resolves.toStrictEqual({ saved: true });
    expect((await readExperience(owner.id)).experience).toBe(1);
    expect((await readSpellsNow(owner.id, questId, tasks.id))[0]).toMatchObject(
      {
        id,
        taskNumber: null,
        createdAt: added.createdAt,
        checkedOff: false,
        text: "Plant basil",
      },
    );
    await expect(
      changeSpellAction({
        questId,
        listId: tasks.id,
        change: { kind: "edit", id, text: "Basil\nNeeds sun" },
      }),
    ).resolves.toMatchObject({ kind: "saved" });

    // A note too long for a plain list can't move there, and its list can't
    // become a plain list.
    await expect(
      changeSpellAction({
        questId,
        listId: tasks.id,
        change: { kind: "move", id, destination: ideas.id },
      }),
    ).resolves.toMatchObject({
      kind: "problem",
      text: matching.stringContaining("one line"),
    });
    await expect(
      savePassageAction({}, formOf(settings(tasks, "plain"))),
    ).resolves.toStrictEqual({
      draft: matching.any(Object),
      error: PASSAGES_COPY.typeTooLong,
    });
    expect((await readPassages(owner.id, questId))[0]).toMatchObject({
      type: "quick-note",
    });
    expect((await readSpellsNow(owner.id, questId, tasks.id))[0]).toMatchObject(
      {
        id,
        text: "Basil\nNeeds sun",
      },
    );
  });

  test("use_case_grimoire_passages", async () => {
    const { her: owner, herData: data, other: stranger } = await twoUsers();
    const quest = await data.quest("Workshop");
    const { id: questId } = quest;
    const [source, destination] = await readPassages(owner.id, questId);
    requireTestCondition(
      source !== undefined && destination !== undefined,
      "The starting lists were not saved",
    );

    const second = await data.task(quest, "Second");
    const first = await data.task(quest, "First");

    const placement = {
      questId,
      listId: source.id,
      change: { kind: "place", id: first.id, before: second.id },
    };

    await expect(changeSpellAction(placement)).resolves.toMatchObject({
      kind: "saved",
    });
    await expect(changeSpellAction(placement)).resolves.toStrictEqual({
      kind: "saved",
    });
    await expect(
      changeSpellAction({
        questId,
        listId: source.id,
        change: { kind: "edit", id: first.id, text: "First draft" },
      }),
    ).resolves.toMatchObject({ kind: "saved" });
    expect(
      (await readSpellsNow(owner.id, questId, source.id)).map(
        ({ text }) => text,
      ),
    ).toStrictEqual(["First draft", "Second"]);

    await expect(
      changeSpellAction({
        questId,
        listId: source.id,
        change: { kind: "move", id: first.id, destination: destination.id },
      }),
    ).resolves.toMatchObject({ kind: "saved" });
    await expect(
      readSpellsNow(owner.id, questId, destination.id),
    ).resolves.toMatchObject([
      {
        id: first.id,
        taskNumber: null,
        text: "First draft",
      },
    ]);

    const removal = {
      questId,
      listId: source.id,
      change: { kind: "remove", id: second.id },
    };
    await signIn(stranger);

    await expect(changeSpellAction(removal)).resolves.toMatchObject({
      kind: "problem",
    });
    await expect(
      readSpellsNow(stranger.id, questId, source.id),
    ).resolves.toStrictEqual([]);
    await expect(
      readSpellsNow(owner.id, questId, source.id),
    ).resolves.toMatchObject([{ id: second.id }]);

    await signIn(owner);

    await expect(changeSpellAction(removal)).resolves.toMatchObject({
      kind: "saved",
    });
    await expect(
      readSpellsNow(owner.id, questId, source.id),
    ).resolves.toStrictEqual([]);
  });
});
