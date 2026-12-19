// "use_case_split_spell" in use-cases/passages.md, against the database:
// a split replaces a list item with its parts in its place, and Undo puts
// the item back.

import { describe, expect, test } from "vitest";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import { readSpellsNow } from "@/server/reads/passages/spell-reads.ts";
import { readExperience } from "@/server/writes/experience/experience-store.ts";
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

describe("list split", () => {
  test("use_case_split_spell", async () => {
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
    const listId = list.id;
    const data = testData(owner);
    const mix = await data.task(quest, "Mix");
    const shop = await data.task(quest, "Shop for flour and yeast", "weekly");
    const bake = await data.task(quest, "Bake");
    const split = {
      kind: "split" as const,
      id: shop.id,
      texts: ["Shop for flour", "Shop for yeast", "Shop for salt"],
    };
    const outsiders = await Promise.all(
      [pending, removed].map((outsider) =>
        writeAndReadPassage(outsider.id, quest.id, listId, split),
      ),
    );

    expect(outsiders.map(({ result }) => result)).toStrictEqual([
      "missing",
      "missing",
    ]);
    expect(
      (
        await writeAndReadPassage(member.id, quest.id, listId, {
          ...split,
          texts: ["Shop for flour", " "],
        })
      ).result,
    ).toBe("invalid-text");

    const saved = await writeAndReadPassage(member.id, quest.id, listId, split);

    // The first part keeps the task, and the rest follow it with new numbers,
    // repeating as it does.
    expect(saved.list?.spells).toMatchObject([
      { id: mix.id, text: "Mix" },
      { id: shop.id, text: "Shop for flour", taskNumber: shop.taskNumber },
      { text: "Shop for yeast", taskNumber: 4, recurring: true },
      { text: "Shop for salt", taskNumber: 5, cadence: "weekly" },
      { id: bake.id, text: "Bake" },
    ]);
    expect((await readExperience(member.id)).counts.adding).toBe(2);

    const version = saved.list?.version;
    requireTestCondition(version !== undefined, "Missing change version");

    const undone = await writeAndReadPassage(owner.id, quest.id, listId, {
      kind: "undo",
      version,
    });

    expect(undone.list?.spells.map(({ text }) => text)).toStrictEqual([
      "Mix",
      "Shop for flour and yeast",
      "Bake",
    ]);

    const redoVersion = undone.list?.version;
    requireTestCondition(redoVersion !== undefined, "Missing redo version");
    const redone = await writeAndReadPassage(owner.id, quest.id, listId, {
      kind: "redo",
      version: redoVersion,
    });

    expect(redone.list?.spells).toStrictEqual(saved.list?.spells);
    expect((await readExperience(member.id)).counts.adding).toBe(2);
  });

  test("use_case_split_spell: Undo keeps a part changed since", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    const [list] = await readPassages(owner.id, quest.id);
    requireTestCondition(list !== undefined, "Missing list");
    const listId = list.id;
    await writeAndReadPassage(owner.id, quest.id, listId, {
      kind: "add",
      text: "Wash and dry",
    });
    const [wash] = await readSpellsNow(owner.id, quest.id, listId);
    requireTestCondition(wash !== undefined, "Missing task");
    const saved = await writeAndReadPassage(owner.id, quest.id, listId, {
      kind: "split",
      id: wash.id,
      texts: ["Wash", "Dry"],
    });
    const dry = saved.list?.spells[1];
    const version = saved.list?.version;
    requireTestCondition(
      dry !== undefined && version !== undefined,
      "Missing split",
    );
    await writeAndReadPassage(owner.id, quest.id, listId, {
      kind: "check",
      id: dry.id,
      checkedOff: true,
    });

    expect(
      (
        await writeAndReadPassage(owner.id, quest.id, listId, {
          kind: "undo",
          version,
        })
      ).result,
    ).toBe("unchanged");
    expect(
      (await readSpellsNow(owner.id, quest.id, listId)).map(({ text }) => text),
    ).toStrictEqual(["Wash", "Dry"]);
  });
});
