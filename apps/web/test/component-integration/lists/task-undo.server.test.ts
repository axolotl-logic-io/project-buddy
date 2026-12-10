import { describe, expect, test } from "vitest";
import { readExperience } from "@/experience/experience-store.ts";
import {
  readListItemsNow,
  writeListContents,
} from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import {
  addInvitee,
  addMember,
  addRemovedMember,
} from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";

describe("task undo", () => {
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
    const [list] = await readLists(owner.id, quest.id);
    requireTestCondition(list !== undefined, "Missing list");
    const added = await writeListContents(owner.id, quest.id, list.id, {
      kind: "add",
      text: "Buy flour",
    });
    const task = added.list?.listItems[0];
    requireTestCondition(task !== undefined, "Missing task");
    const checked = await writeListContents(member.id, quest.id, list.id, {
      kind: "check",
      id: task.id,
      checkedOff: true,
    });
    const version = checked.list?.version;
    requireTestCondition(version !== undefined, "Missing change version");
    const edit = { kind: "edit", id: task.id, text: "Buy rye flour" } as const;

    expect(
      (await writeListContents(pending.id, quest.id, list.id, edit)).result,
    ).toBe("missing");
    expect(
      (await writeListContents(removed.id, quest.id, list.id, edit)).result,
    ).toBe("missing");

    await writeListContents(owner.id, quest.id, list.id, edit);
    const undone = await writeListContents(owner.id, quest.id, list.id, {
      kind: "undo",
      version,
    });

    expect(undone.list?.listItems).toMatchObject([
      { id: task.id, text: edit.text, checkedOff: false },
    ]);
    expect((await readExperience(member.id)).counts["checking-off"]).toBe(0);
    expect(
      (
        await writeListContents(owner.id, quest.id, list.id, {
          kind: "undo",
          version,
        })
      ).result,
    ).toBe("unchanged");

    const redoVersion = undone.list?.version;
    requireTestCondition(redoVersion !== undefined, "Missing redo version");
    const redone = await writeListContents(owner.id, quest.id, list.id, {
      kind: "redo",
      version: redoVersion,
    });

    expect(redone.list?.listItems).toMatchObject([
      { id: task.id, text: edit.text, checkedOff: true },
    ]);
    expect((await readExperience(member.id)).counts["checking-off"]).toBe(1);
    expect((await readExperience(owner.id)).counts["checking-off"]).toBe(0);

    const undoVersion = redone.list?.version;
    requireTestCondition(undoVersion !== undefined, "Missing undo version");
    const undoneAgain = await writeListContents(owner.id, quest.id, list.id, {
      kind: "undo",
      version: undoVersion,
    });

    expect(undoneAgain.list?.listItems).toMatchObject([
      { id: task.id, checkedOff: false },
    ]);
  });

  test("use_case_change_tasks: Undo keeps the changes made since", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    const [list] = await readLists(owner.id, quest.id);
    requireTestCondition(list !== undefined, "Missing list");
    const listId = list.id;
    function change(
      body: Parameters<typeof writeListContents>[3],
    ): ReturnType<typeof writeListContents> {
      return writeListContents(owner.id, quest.id, listId, body);
    }
    await change({ kind: "add", text: "Mix" });
    await change({ kind: "add", text: "Proof" });
    await change({ kind: "add", text: "Bake" });
    const [mix, proof, bake] = await readListItemsNow(
      owner.id,
      quest.id,
      list.id,
    );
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

    expect(restored.list?.listItems).toMatchObject([
      { id: proof.id, text: "Proof", taskNumber: proof.taskNumber },
    ]);
    // Mix was removed after its edit, so undoing the edit leaves it removed.
    expect((await change({ kind: "undo", version: edited })).result).toBe(
      "unchanged",
    );
  });

  test("redo restores an added task and expires after a later list change", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    const [list] = await readLists(owner.id, quest.id);
    requireTestCondition(list !== undefined, "Missing list");
    const listId = list.id;
    function change(
      body: Parameters<typeof writeListContents>[3],
    ): ReturnType<typeof writeListContents> {
      return writeListContents(owner.id, quest.id, listId, body);
    }

    const added = await change({ kind: "add", text: "Mix" });
    requireTestCondition(added.list !== undefined, "Missing added task");
    const undone = await change({ kind: "undo", version: added.list.version });
    requireTestCondition(undone.list !== undefined, "Missing undone change");
    const redone = await change({ kind: "redo", version: undone.list.version });
    requireTestCondition(redone.list !== undefined, "Missing redone change");

    expect(redone.list.listItems).toStrictEqual(added.list.listItems);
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
      readListItemsNow(owner.id, quest.id, list.id),
    ).resolves.toMatchObject([{ text: "Bake" }]);
  });
});
