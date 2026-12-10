import { describe, expect, test } from "vitest";
import { saveUserName } from "@/accounts/users-store.ts";
import {
  changeListItemNote,
  readListItemNotes,
} from "@/lists/list-item-note-store.ts";
import {
  readListItemsNow,
  writeListContents,
} from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import {
  addInvitee,
  addMember,
} from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

const TEXT = "Bring the updated outline";
const AUTHOR = "Autumn";

describe("use_case_note_list_item", () => {
  test("only members change notes, and edits and removals require the current revision", async () => {
    const [owner, member, pending] = await Promise.all([
      testUser(),
      testUser(),
      testUser(),
    ]);
    const data = testData(owner);
    const quest = await data.quest();
    const task = await data.task(quest, "Discuss the draft");
    await addMember(owner, quest.id, member);
    await addInvitee(owner, quest.id, pending);
    await saveUserName(member.id, AUTHOR);
    const target = { questId: quest.id, itemId: task.id };
    const add = { ...target, change: { kind: "add", text: TEXT } } as const;

    await expect(changeListItemNote(pending.id, add)).resolves.toMatchObject({
      kind: "missing",
    });
    await expect(
      writeExpiresRead(
        () => readListItemNotes(owner.id, quest.id, task.id),
        () => changeListItemNote(member.id, add),
      ),
    ).resolves.toBe(true);

    const [note] = await readListItemNotes(owner.id, quest.id, task.id);
    requireTestCondition(note !== undefined, "The member's note is saved");
    const version = { id: note.id, revision: note.revision };
    const edit = {
      kind: "edit",
      ...version,
      text: "Send the outline",
    } as const;

    await expect(
      changeListItemNote(owner.id, { ...target, change: edit }),
    ).resolves.toMatchObject({ kind: "saved" });

    const remove = { kind: "remove", ...version } as const;

    await expect(
      changeListItemNote(member.id, { ...target, change: remove }),
    ).resolves.toMatchObject({ kind: "changed" });
    await expect(
      readListItemNotes(owner.id, quest.id, task.id),
    ).resolves.toMatchObject([{ text: edit.text, author: AUTHOR }]);
    await expect(
      readListItemNotes(pending.id, quest.id, task.id),
    ).resolves.toStrictEqual([]);
  });

  test("undoing item removal restores its notes and their count", async () => {
    const owner = await testUser();
    const data = testData(owner);
    const quest = await data.quest();
    const task = await data.task(quest, "Discuss the draft");
    const [list] = await readLists(owner.id, quest.id);
    requireTestCondition(list !== undefined, "The quest has a Tasks list");
    await changeListItemNote(owner.id, {
      questId: quest.id,
      itemId: task.id,
      change: { kind: "add", text: TEXT },
    });
    const notes = await readListItemNotes(owner.id, quest.id, task.id);

    expect(notes).toHaveLength(1);

    const removed = await writeListContents(owner.id, quest.id, list.id, {
      kind: "remove",
      id: task.id,
    });
    const version = removed.list?.version;
    requireTestCondition(version !== undefined, "The task can be restored");

    await expect(
      readListItemNotes(owner.id, quest.id, task.id),
    ).resolves.toStrictEqual([]);

    const undone = await writeListContents(owner.id, quest.id, list.id, {
      kind: "undo",
      version,
    });
    requireTestCondition(undone.list !== undefined, "Missing undone change");

    await expect(
      readListItemNotes(owner.id, quest.id, task.id),
    ).resolves.toStrictEqual(notes);
    await expect(
      readListItemsNow(owner.id, quest.id, list.id),
    ).resolves.toMatchObject([{ id: task.id, noteCount: 1 }]);

    const redone = await writeListContents(owner.id, quest.id, list.id, {
      kind: "redo",
      version: undone.list.version,
    });

    expect(redone.list?.listItems).toStrictEqual([]);
    await expect(
      readListItemNotes(owner.id, quest.id, task.id),
    ).resolves.toStrictEqual([]);
  });
});
