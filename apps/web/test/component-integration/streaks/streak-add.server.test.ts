import { describe, expect, test } from "vitest";
import type { User } from "@/accounts/users-store.ts";
import { readExperience } from "@/experience/experience-store.ts";
import type { QuestId } from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";
import { writeListContents } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import { changeQuestStatus } from "@/quests/quest-status-store.ts";
import { readStreakTaskLists } from "@/streaks/streak-add-store.ts";
import { readStreakQuests } from "@/streaks/streak-store.ts";
import { matching } from "../../support/matchers.mts";
import { addMember } from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

interface Destination {
  readonly questId: QuestId;
  readonly id: ListId;
}

async function newQuestLists(owner: User): Promise<{
  readonly tasks: Destination;
  readonly ideas: Destination;
}> {
  const quest = await testData(owner).quest("Garden");
  const [tasks, ideas] = await readLists(owner.id, quest.id);
  requireTestCondition(
    tasks !== undefined && ideas !== undefined,
    "Garden has no starting lists",
  );
  return {
    tasks: { id: tasks.id, questId: quest.id },
    ideas: { id: ideas.id, questId: quest.id },
  };
}

function addMonthly(
  actor: User,
  list: Destination,
  text: string,
): ReturnType<typeof writeListContents> {
  return writeListContents(actor.id, list.questId, list.id, {
    kind: "add",
    cadence: "monthly",
    text,
  });
}

describe("use_case_home_add_recurring_task", () => {
  test("the first recurring task expires another member's Home streak read", async () => {
    const owner = await testUser();
    const member = await testUser();
    const { tasks } = await newQuestLists(owner);
    await addMember(owner, tasks.questId, member);

    await expect(
      writeExpiresRead(
        () => readStreakQuests(owner.id),
        () => addMonthly(member, tasks, "Prune the roses"),
      ),
    ).resolves.toBe(true);

    const [streak] = await readStreakQuests(owner.id);

    expect(streak?.tasks).toStrictEqual([
      matching.objectContaining({
        text: "Prune the roses",
        cadence: "monthly",
        done: false,
      }),
    ]);
  });

  test("an add at the end records the cadence, experience and Undo in one list change", async () => {
    const owner = await testUser();
    const { tasks } = await newQuestLists(owner);
    const before = await writeListContents(owner.id, tasks.questId, tasks.id, {
      kind: "add",
      text: "Buy gloves",
    });
    const experience = await readExperience(owner.id);

    const added = await addMonthly(owner, tasks, "  Prune the roses  ");
    const version = added.list?.version;
    requireTestCondition(
      version !== undefined && before.list !== undefined,
      "The list changes did not save",
    );

    expect(version).toBe(before.list.version + 1);
    expect(
      added.list?.listItems.map(({ text, recurring, cadence }) => ({
        text,
        recurring,
        cadence,
      })),
    ).toStrictEqual([
      { text: "Buy gloves", recurring: false, cadence: "daily" },
      { text: "Prune the roses", recurring: true, cadence: "monthly" },
    ]);
    expect((await readExperience(owner.id)).experience).toBe(
      experience.experience + 1,
    );

    const undone = await writeListContents(owner.id, tasks.questId, tasks.id, {
      kind: "undo",
      version,
    });

    expect(undone.list?.listItems.map(({ text }) => text)).toStrictEqual([
      "Buy gloves",
    ]);
  });

  test("adding a recurring task to a plain list is refused", async () => {
    const owner = await testUser();
    const { ideas } = await newQuestLists(owner);

    await expect(
      addMonthly(owner, ideas, "Prune the roses"),
    ).resolves.toStrictEqual({ result: "missing" });
  });

  test("adding a recurring task to a Completed quest is refused", async () => {
    const owner = await testUser();
    const { tasks } = await newQuestLists(owner);
    await changeQuestStatus(owner.id, {
      questId: tasks.questId,
      revision: 0,
      fromStatus: "active",
      toStatus: "completed",
    });

    await expect(
      addMonthly(owner, tasks, "Prune the roses"),
    ).resolves.toStrictEqual({ result: "missing" });
  });

  test("the default ignores other people's adds and falls back when the user's newest list is unavailable", async () => {
    const owner = await testUser();
    const member = await testUser();
    const first = (await newQuestLists(member)).tasks;
    const latest = (await newQuestLists(member)).tasks;
    const shared = (await newQuestLists(owner)).tasks;
    await addMember(owner, shared.questId, member);
    await addMonthly(member, shared, "Pot the herbs");
    await addMonthly(member, latest, "Prune the roses");
    await addMonthly(owner, shared, "Check the trellis");

    expect((await readStreakTaskLists(member.id)).defaults.monthly).toBe(
      latest.id,
    );

    await changeQuestStatus(member.id, {
      questId: latest.questId,
      revision: 0,
      fromStatus: "active",
      toStatus: "completed",
    });

    expect((await readStreakTaskLists(member.id)).defaults.monthly).toBe(
      first.id,
    );
  });
});
