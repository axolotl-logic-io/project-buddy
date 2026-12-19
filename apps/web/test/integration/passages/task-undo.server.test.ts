import { eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { changeSpellAction } from "@/actions/passages/spell-actions.ts";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { passageChanges } from "@/server/infrastructure/db/tables/passage-changes.ts";
import { spells } from "@/server/infrastructure/db/tables/passages.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import { readSpellsNow } from "@/server/reads/passages/spell-reads.ts";
import { readExperience } from "@/server/writes/experience/experience-store.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import {
  addInvitee,
  addMember,
  addRemovedMember,
} from "../../support/grimoires/grimoire-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import {
  testData,
  writeAndReadPassage,
} from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { signIn } from "../test-database/session-test-kit.ts";

describe("task undo", () => {
  test("the returned Undo and Redo work once each", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    const [list] = await readPassages(owner.id, quest.id);
    requireTestCondition(list !== undefined, "Missing list");
    await signIn(owner);

    const added = await changeSpellAction({
      questId: quest.id,
      listId: list.id,
      change: { kind: "add", text: "Buy flour" },
    });
    requireTestCondition(
      added.kind === "saved" && added.historyRequest?.change.kind === "undo",
      "The add offered no Undo",
    );
    const undone = await changeSpellAction(added.historyRequest);
    requireTestCondition(
      undone.kind === "saved" && undone.historyRequest?.change.kind === "redo",
      "The Undo offered no Redo",
    );

    await expect(
      readSpellsNow(owner.id, quest.id, list.id),
    ).resolves.toStrictEqual([]);
    await expect(
      changeSpellAction(added.historyRequest),
    ).resolves.toMatchObject({ kind: "problem" });
    await expect(
      changeSpellAction(undone.historyRequest),
    ).resolves.toMatchObject({ kind: "saved" });
    await expect(
      changeSpellAction(undone.historyRequest),
    ).resolves.toMatchObject({ kind: "problem" });
    await expect(
      readSpellsNow(owner.id, quest.id, list.id),
    ).resolves.toMatchObject([{ text: "Buy flour" }]);
  });

  test("a persisted recurring change still undoes and redoes", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    const [list] = await readPassages(owner.id, quest.id);
    requireTestCondition(list !== undefined, "Missing list");
    const added = await writeAndReadPassage(owner.id, quest.id, list.id, {
      kind: "add",
      text: "Water the plants",
    });
    requireTestCondition(added.list?.version === 1, "Missing add change");
    const [before] = await getDb()
      .select()
      .from(spells)
      .where(eq(spells.listId, list.id));
    requireTestCondition(before !== undefined, "Missing task row");
    await signIn(owner);

    await expect(
      changeSpellAction({
        questId: quest.id,
        listId: list.id,
        change: { kind: "recurring", id: before.id, cadence: "weekly" },
      }),
    ).resolves.toMatchObject({
      kind: "problem",
      text: PASSAGES_COPY.invalidChange,
    });

    const [after] = await getDb()
      .update(spells)
      .set({
        recurring: true,
        cadence: "weekly",
        recurringSince: before.createdAt,
      })
      .where(eq(spells.id, before.id))
      .returning();
    requireTestCondition(after !== undefined, "Missing recurring task row");
    await getDb()
      .update(passageChanges)
      .set({ inverse: { kind: "recurring", before, after } })
      .where(eq(passageChanges.listId, list.id));

    const undone = await writeAndReadPassage(owner.id, quest.id, list.id, {
      kind: "undo",
      version: 1,
    });
    const redoVersion = undone.list?.version;
    requireTestCondition(redoVersion !== undefined, "Missing redo change");

    expect(undone.list?.spells[0]).toMatchObject({
      recurring: false,
      cadence: "daily",
    });

    const redone = await writeAndReadPassage(owner.id, quest.id, list.id, {
      kind: "redo",
      version: redoVersion,
    });

    expect(redone.list?.spells[0]).toMatchObject({
      recurring: true,
      cadence: "weekly",
    });
  });

  test("use_case_change_tasks", async () => {
    const [owner, member, pending, removed] = await Promise.all([
      testUser(),
      testUser(),
      testUser(),
      testUser(),
    ]);
    const quest = await testData(owner).quest();
    await addInvitee(owner, quest.id, pending);
    await addMember(owner, quest.id, member);
    await addRemovedMember(owner, quest.id, removed);
    const [list] = await readPassages(owner.id, quest.id);
    requireTestCondition(list !== undefined, "Missing list");
    const added = await writeAndReadPassage(owner.id, quest.id, list.id, {
      kind: "add",
      text: "Buy flour",
    });
    const task = added.list?.spells[0];
    requireTestCondition(task !== undefined, "Missing task");
    const checked = await writeAndReadPassage(member.id, quest.id, list.id, {
      kind: "check",
      id: task.id,
      checkedOff: true,
    });
    const version = checked.list?.version;
    requireTestCondition(version !== undefined, "Missing change version");
    const edit = { kind: "edit", id: task.id, text: "Buy rye flour" } as const;
    const editCadence = { ...edit, cadence: "weekly" } as const;

    expect(
      (await writeAndReadPassage(pending.id, quest.id, list.id, editCadence))
        .result,
    ).toBe("missing");
    expect(
      (await writeAndReadPassage(removed.id, quest.id, list.id, editCadence))
        .result,
    ).toBe("missing");

    await writeAndReadPassage(owner.id, quest.id, list.id, edit);
    const undone = await writeAndReadPassage(owner.id, quest.id, list.id, {
      kind: "undo",
      version,
    });

    expect(undone.list?.spells).toMatchObject([
      { id: task.id, text: edit.text, checkedOff: false },
    ]);
    expect((await readExperience(member.id)).counts["checking-off"]).toBe(0);
    expect(
      (
        await writeAndReadPassage(owner.id, quest.id, list.id, {
          kind: "undo",
          version,
        })
      ).result,
    ).toBe("unchanged");

    const redoVersion = undone.list?.version;
    requireTestCondition(redoVersion !== undefined, "Missing redo version");
    const redone = await writeAndReadPassage(owner.id, quest.id, list.id, {
      kind: "redo",
      version: redoVersion,
    });

    expect(redone.list?.spells).toMatchObject([
      { id: task.id, text: edit.text, checkedOff: true },
    ]);
    expect((await readExperience(member.id)).counts["checking-off"]).toBe(1);
    expect((await readExperience(owner.id)).counts["checking-off"]).toBe(0);

    const undoVersion = redone.list?.version;
    requireTestCondition(undoVersion !== undefined, "Missing undo version");
    const undoneAgain = await writeAndReadPassage(owner.id, quest.id, list.id, {
      kind: "undo",
      version: undoVersion,
    });

    expect(undoneAgain.list?.spells).toMatchObject([
      { id: task.id, checkedOff: false },
    ]);
  });

  test("use_case_change_tasks: Undo keeps the changes made since", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    const [list] = await readPassages(owner.id, quest.id);
    requireTestCondition(list !== undefined, "Missing list");
    const listId = list.id;
    function change(
      body: Parameters<typeof writeAndReadPassage>[3],
    ): ReturnType<typeof writeAndReadPassage> {
      return writeAndReadPassage(owner.id, quest.id, listId, body);
    }
    await change({ kind: "add", text: "Mix" });
    await change({ kind: "add", text: "Proof" });
    await change({ kind: "add", text: "Bake" });
    const [mix, proof, bake] = await readSpellsNow(owner.id, quest.id, list.id);
    requireTestCondition(
      mix !== undefined && proof !== undefined && bake !== undefined,
      "Missing tasks",
    );

    const removed = (await change({ kind: "remove", id: proof.id })).list
      ?.version;
    const edited = (await change({ kind: "edit", id: mix.id, text: "Knead" }))
      .list?.version;
    requireTestCondition(
      removed !== undefined && edited !== undefined,
      "Missing change version",
    );
    await change({ kind: "remove", id: bake.id });
    await change({ kind: "remove", id: mix.id });

    // Proof's old neighbour, Bake, is gone, so Proof goes back at the end.
    const restored = await change({ kind: "undo", version: removed });

    expect(restored.list?.spells).toMatchObject([
      { id: proof.id, text: "Proof", taskNumber: proof.taskNumber },
    ]);
    // Mix was removed after its edit, so undoing the edit leaves it removed.
    expect((await change({ kind: "undo", version: edited })).result).toBe(
      "unchanged",
    );
  });

  test("undoing a cadence edit preserves a newer task text through redo", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    const [list] = await readPassages(owner.id, quest.id);
    requireTestCondition(list !== undefined, "Missing list");
    const task = await testData(owner).task(quest, "Mix");
    const edited = await writeAndReadPassage(owner.id, quest.id, list.id, {
      kind: "edit",
      id: task.id,
      text: "Mix dough",
      cadence: "weekly",
    });
    requireTestCondition(edited.result === "saved", "Missing edit");

    const renamed = await writeAndReadPassage(owner.id, quest.id, list.id, {
      kind: "edit",
      id: task.id,
      text: "Mix rye dough",
    });

    expect(renamed.list?.spells).toMatchObject([
      { text: "Mix rye dough", recurring: true, cadence: "weekly" },
    ]);

    const undone = await writeAndReadPassage(owner.id, quest.id, list.id, {
      kind: "undo",
      version: edited.version,
    });
    requireTestCondition(undone.result === "saved", "Missing Undo");

    expect(undone.list?.spells).toMatchObject([
      { text: "Mix rye dough", recurring: false },
    ]);

    const redone = await writeAndReadPassage(owner.id, quest.id, list.id, {
      kind: "redo",
      version: undone.version,
    });

    expect(redone.list?.spells).toMatchObject([
      { text: "Mix rye dough", recurring: true, cadence: "weekly" },
    ]);
  });

  test("a placed spell can return before its old neighbour and move again", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    const [list] = await readPassages(owner.id, quest.id);
    requireTestCondition(list !== undefined, "Missing list");
    const listId = list.id;
    function change(
      body: Parameters<typeof writeAndReadPassage>[3],
    ): ReturnType<typeof writeAndReadPassage> {
      return writeAndReadPassage(owner.id, quest.id, listId, body);
    }

    await change({ kind: "add", text: "Mix" });
    await change({ kind: "add", text: "Proof" });
    const added = await change({ kind: "add", text: "Bake" });
    const [mix, proof, bake] = added.list?.spells ?? [];
    requireTestCondition(
      mix !== undefined && proof !== undefined && bake !== undefined,
      "Missing tasks",
    );

    const placed = await change({ kind: "place", id: mix.id, before: bake.id });
    requireTestCondition(placed.list !== undefined, "Missing placement");

    expect(placed.list.spells).toMatchObject([
      { id: proof.id },
      { id: mix.id },
      { id: bake.id },
    ]);

    const undone = await change({ kind: "undo", version: placed.list.version });
    requireTestCondition(undone.list !== undefined, "Missing Undo version");

    expect(undone.list.spells).toMatchObject([
      { id: mix.id },
      { id: proof.id },
      { id: bake.id },
    ]);

    const redone = await change({ kind: "redo", version: undone.list.version });

    expect(redone.list?.spells).toStrictEqual(placed.list.spells);
  });

  test("redo restores an added task and expires after a later list change", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    const [list] = await readPassages(owner.id, quest.id);
    requireTestCondition(list !== undefined, "Missing list");
    const listId = list.id;
    function change(
      body: Parameters<typeof writeAndReadPassage>[3],
    ): ReturnType<typeof writeAndReadPassage> {
      return writeAndReadPassage(owner.id, quest.id, listId, body);
    }

    const added = await change({ kind: "add", text: "Mix" });
    requireTestCondition(added.list !== undefined, "Missing added task");
    const undone = await change({ kind: "undo", version: added.list.version });
    requireTestCondition(undone.list !== undefined, "Missing undone change");
    const redone = await change({ kind: "redo", version: undone.list.version });
    requireTestCondition(redone.list !== undefined, "Missing redone change");

    expect(redone.list.spells).toStrictEqual(added.list.spells);
    expect((await readExperience(owner.id)).counts.adding).toBe(1);

    const undoneAgain = await change({
      kind: "undo",
      version: redone.list.version,
    });
    requireTestCondition(undoneAgain.list !== undefined, "Missing second Undo");
    await change({ kind: "add", text: "Bake" });

    expect(
      (await change({ kind: "redo", version: undoneAgain.list.version }))
        .result,
    ).toBe("unchanged");
    await expect(
      readSpellsNow(owner.id, quest.id, list.id),
    ).resolves.toMatchObject([{ text: "Bake" }]);
  });
});
