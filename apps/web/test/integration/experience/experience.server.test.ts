import { describe, expect, test } from "vitest";
import { saveQuickAdd } from "@/actions/passages/quick-add-actions.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import {
  removeEssay,
  saveParagraph,
} from "@/server/writes/essays/essay-store.ts";
import { readExperience } from "@/server/writes/experience/experience-store.ts";
import { changeGrimoireStatus } from "@/server/writes/grimoires/store.ts";
import { savePassage } from "@/server/writes/passages/passage-store.ts";
import { NO_EVENTS } from "@/shared/domain/experience/experience.ts";
import { addMember } from "../../support/grimoires/grimoire-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import {
  testData,
  writeAndReadPassage,
} from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { signIn } from "../test-database/session-test-kit.ts";

// The experience the first circle ends at, where the second starts.
const SECOND_CIRCLE_START = 5;
const FIRST_WRITING_EVENT_WORDS = 100;

// A new user's quest and its two starting lists.
async function ownGrimoire(): Promise<{
  readonly owner: Awaited<ReturnType<typeof testUser>>;
  readonly quest: Awaited<ReturnType<ReturnType<typeof testData>["quest"]>>;
  readonly tasks: Awaited<ReturnType<typeof readPassages>>[number];
  readonly ideas: Awaited<ReturnType<typeof readPassages>>[number];
}> {
  const owner = await testUser();
  const quest = await testData(owner).quest();
  const [tasks, ideas] = await readPassages(owner.id, quest.id);
  if (tasks === undefined || ideas === undefined) {
    throw new Error("Missing lists");
  }
  return { owner, quest, tasks, ideas };
}

describe("experience", () => {
  test("use_case_experience", async () => {
    const [owner, member] = await Promise.all([testUser(), testUser()]);
    const quest = await testData(owner).quest();
    await addMember(owner, quest.id, member);
    const [list] = await readPassages(member.id, quest.id);
    requireTestCondition(list !== undefined, "Missing list");
    const added = await writeAndReadPassage(member.id, quest.id, list.id, {
      kind: "add",
      text: "Pack lunch",
    });
    const task = added.list?.spells[0];
    requireTestCondition(task !== undefined, "Missing task");
    await writeAndReadPassage(owner.id, quest.id, list.id, {
      kind: "check",
      id: task.id,
      checkedOff: true,
    });
    await changeGrimoireStatus(member.id, quest.id, "deleted");

    expect((await readExperience(member.id)).counts).toMatchObject({
      adding: 1,
    });
    expect((await readExperience(owner.id)).counts["checking-off"]).toBe(1);

    const unchecked = await writeAndReadPassage(member.id, quest.id, list.id, {
      kind: "check",
      id: task.id,
      checkedOff: false,
    });
    await changeGrimoireStatus(owner.id, quest.id, "active");

    expect((await readExperience(member.id)).experience).toBe(1);
    expect((await readExperience(owner.id)).experience).toBe(0);

    const version = unchecked.list?.version;
    requireTestCondition(version !== undefined, "Missing version to undo");

    await expect(
      writeAndReadPassage(member.id, quest.id, list.id, {
        kind: "undo",
        version,
      }),
    ).resolves.toMatchObject({
      result: "saved",
      list: { spells: [{ checkedOff: true }] },
    });
    expect((await readExperience(owner.id)).counts["checking-off"]).toBe(1);
    expect((await readExperience(member.id)).counts["checking-off"]).toBe(0);
  });

  test("use_case_experience: removing an essay keeps its Writing events", async () => {
    const { owner, quest } = await ownGrimoire();
    const essay = await savePassage(owner.id, quest.id, {
      type: "essay",
      name: "River records",
    });
    requireTestCondition(
      typeof essay === "object" && "id" in essay,
      "Essay not created",
    );
    const address = { questId: quest.id, essayId: essay.id };
    const before = await readExperience(owner.id);
    const saved = await saveParagraph(owner.id, address, {
      text: "river ".repeat(FIRST_WRITING_EVENT_WORDS),
    });

    expect(saved.kind).toBe("saved");
    await expect(removeEssay(owner.id, address)).resolves.toBe(true);
    await expect(readExperience(owner.id)).resolves.toMatchObject({
      counts: { writing: 1 },
      experience: before.experience + 1,
    });
  });

  test("use_case_experience: a new user starts at Circle 1 · Initiate with no events", async () => {
    const user = await testUser();

    await expect(readExperience(user.id)).resolves.toStrictEqual({
      counts: NO_EVENTS,
      experience: 0,
      slayingExperience: 0,
      circle: 1,
      title: "Initiate",
      circleStart: 0,
      nextCircleStart: SECOND_CIRCLE_START,
    });
  });

  test("use_case_experience: removing a list item keeps its event", async () => {
    const { owner, quest, tasks } = await ownGrimoire();
    const added = await writeAndReadPassage(owner.id, quest.id, tasks.id, {
      kind: "add",
      text: "Sweep the studio",
    });
    const [spell] = added.list?.spells ?? [];
    requireTestCondition(spell !== undefined, "Missing list item");

    await expect(
      writeAndReadPassage(owner.id, quest.id, tasks.id, {
        kind: "remove",
        id: spell.id,
      }),
    ).resolves.toMatchObject({ result: "saved", list: { spells: [] } });
    expect((await readExperience(owner.id)).counts.adding).toBe(1);
  });

  test("use_case_experience: Quick Add earns Adding", async () => {
    const { owner, quest, tasks } = await ownGrimoire();
    await signIn(owner);

    await expect(
      saveQuickAdd({
        questId: quest.id,
        listId: tasks.id,
        text: "Order cones",
      }),
    ).resolves.toStrictEqual({ kind: "saved" });
    expect((await readExperience(owner.id)).counts.adding).toBe(1);
  });
});
