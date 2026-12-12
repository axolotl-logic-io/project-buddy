import { describe, expect, test } from "vitest";
import { saveTimeZone, type User } from "@/accounts/users-store.ts";
import { readActivity } from "@/health/health-store.ts";
import {
  type ListItem,
  readListItemsNow,
  writeListContents,
} from "@/lists/list-item-store.ts";
import { type List, readLists, saveList } from "@/lists/list-store.ts";
import { changeQuestStatus } from "@/quests/quest-status-store.ts";
import type { Quest } from "@/quests/store.ts";
import { readTaskHistory } from "@/streaks/streak-store.ts";
import { BURNOUT_WISP } from "../../support/fights-test-kit.ts";
import {
  addInvitee,
  addMember,
} from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import {
  noonZone,
  testDatabaseTime,
} from "../../support/test-database/clock-test-kit.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { seedFight } from "../../support/test-database/fight-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import {
  tagsExpiredBy,
  tagsKeptBy,
} from "../test-database/read-cache-test-kit.ts";

async function twoQuests(): Promise<{
  readonly owner: User;
  readonly origin: Quest;
  readonly destination: Quest;
  readonly tasks: List;
  readonly incoming: List;
  readonly task: ListItem;
}> {
  const owner = await testUser();
  const data = testData(owner);
  const origin = await data.quest("Life admin");
  const destination = await data.quest("Learn Portuguese");
  const [tasks] = await readLists(owner.id, origin.id);
  const [incoming] = await readLists(owner.id, destination.id);
  requireTestCondition(
    tasks !== undefined && incoming !== undefined,
    "Both quests have Tasks",
  );
  const task = await data.task(origin, "Buy a Portuguese phrasebook");
  return { owner, origin, destination, tasks, incoming, task };
}

describe("use_case_quest_lists", () => {
  test("both quests must be open and the destination must be Active", async () => {
    const { owner, origin, destination, tasks, incoming, task } =
      await twoQuests();
    const member = await testUser();
    await addMember(owner, origin.id, member);
    await addInvitee(owner, destination.id, member);
    const change = {
      kind: "move",
      id: task.id,
      destination: incoming.id,
      destinationQuest: destination.id,
    } as const;

    await expect(
      writeListContents(member.id, origin.id, tasks.id, change),
    ).resolves.toMatchObject({ result: "missing" });
    await expect(
      saveList(
        member.id,
        origin.id,
        { name: tasks.name, type: "task" },
        { listId: tasks.id, destination: destination.id },
      ),
    ).resolves.toBeUndefined();

    await changeQuestStatus(owner.id, {
      questId: destination.id,
      revision: destination.statusRevision,
      fromStatus: "active",
      toStatus: "completed",
    });

    await expect(
      writeListContents(owner.id, origin.id, tasks.id, change),
    ).resolves.toMatchObject({ result: "missing" });
    await expect(
      saveList(
        owner.id,
        origin.id,
        { name: tasks.name, type: "task" },
        { listId: tasks.id, destination: destination.id },
      ),
    ).resolves.toBeUndefined();
    await expect(
      readListItemsNow(owner.id, origin.id, tasks.id),
    ).resolves.toMatchObject([{ id: task.id }]);
  });

  test("moving between shared quests changes who sees the task and expires both scrolls", async () => {
    expect.hasAssertions();

    const { owner, origin, destination, tasks, incoming, task } =
      await twoQuests();
    const [mover, oldMember, newMember] = await Promise.all([
      testUser(),
      testUser(),
      testUser(),
    ]);
    await addMember(owner, origin.id, mover);
    await addMember(owner, destination.id, mover);
    await addMember(owner, origin.id, oldMember);
    await addMember(owner, destination.id, newMember);
    const following = await testData(owner).task(origin, "Renew the passport");

    await expect(
      readListItemsNow(oldMember.id, origin.id, tasks.id),
    ).resolves.toMatchObject([{ id: task.id }, { id: following.id }]);
    await expect(
      readListItemsNow(newMember.id, destination.id, incoming.id),
    ).resolves.toStrictEqual([]);

    const originReads = await tagsKeptBy(() =>
      readListItemsNow(oldMember.id, origin.id, tasks.id),
    );
    const destinationReads = await tagsKeptBy(() =>
      readListItemsNow(newMember.id, destination.id, incoming.id),
    );
    const expired = await tagsExpiredBy(async () => {
      await expect(
        writeListContents(mover.id, origin.id, tasks.id, {
          kind: "move",
          id: task.id,
          destination: incoming.id,
          destinationQuest: destination.id,
        }),
      ).resolves.toMatchObject({ result: "saved" });
    });

    expect([...originReads].some((tag) => expired.has(tag))).toBe(true);
    expect([...destinationReads].some((tag) => expired.has(tag))).toBe(true);
    await expect(
      readListItemsNow(oldMember.id, origin.id, tasks.id),
    ).resolves.toMatchObject([{ id: following.id }]);
    await expect(
      readListItemsNow(oldMember.id, destination.id, incoming.id),
    ).resolves.toStrictEqual([]);
    await expect(
      readListItemsNow(newMember.id, destination.id, incoming.id),
    ).resolves.toMatchObject([{ id: task.id }]);
  });

  test("a moved recurring check-off keeps its streak and experience and counts only in the original fight", async () => {
    const { owner, origin, destination, tasks, incoming, task } =
      await twoQuests();
    const now = await testDatabaseTime();
    await saveTimeZone(owner.id, noonZone(now));
    const member = await testUser();
    await addMember(owner, destination.id, member);
    await testData(owner).task(destination, "Review flashcards");
    await seedFight(owner, BURNOUT_WISP.id, now, { quest: origin.id });
    await seedFight(member, BURNOUT_WISP.id, now, { quest: destination.id });

    await writeListContents(owner.id, origin.id, tasks.id, {
      kind: "recurring",
      id: task.id,
      cadence: "weekly",
    });
    await writeListContents(owner.id, origin.id, tasks.id, {
      kind: "check",
      id: task.id,
      checkedOff: true,
    });
    const afterCheck = await testDatabaseTime();
    const original = await readActivity(owner.id, afterCheck);
    const oldHistory = await readTaskHistory(owner.id, origin.id, afterCheck);
    const checkOff = oldHistory?.checkOffs[0];
    requireTestCondition(
      checkOff !== undefined && original.fight !== undefined,
      "The fight and check-off are present",
    );

    expect(original.fight.hitPointsLeft).toBeLessThan(
      original.fight.monster.hitPoints,
    );

    const moved = await writeListContents(owner.id, origin.id, tasks.id, {
      kind: "move",
      id: task.id,
      destination: incoming.id,
      destinationQuest: destination.id,
    });

    requireTestCondition(moved.result === "saved", "The imprint was moved");
    const sourceAfterMove = (await readLists(owner.id, origin.id)).find(
      ({ id }) => id === tasks.id,
    );

    expect(sourceAfterMove?.version).toBe(moved.version);

    const afterMove = await testDatabaseTime();
    const oldFight = await readActivity(owner.id, afterMove);
    const newFight = await readActivity(member.id, afterMove);

    expect(oldFight.experience).toStrictEqual(original.experience);
    expect(oldFight.health).toBe(original.health);
    expect(oldFight.fight?.hitPointsLeft).toBe(original.fight.hitPointsLeft);
    expect(newFight.fight?.hitPointsLeft).toBe(BURNOUT_WISP.hitPoints);
    await expect(
      readTaskHistory(member.id, destination.id, afterMove),
    ).resolves.toMatchObject({
      checkOffs: [{ number: 2, dates: checkOff.dates }],
    });
    await expect(
      readListItemsNow(member.id, destination.id, incoming.id),
    ).resolves.toMatchObject([
      { text: "Review flashcards" },
      {
        id: task.id,
        taskNumber: 2,
        recurring: true,
        cadence: "weekly",
        checkedOff: true,
      },
    ]);
  });
});

describe("use_case_move_list", () => {
  test("all tasks keep their checkmarks and repeat when their list moves, in saved order with new task numbers", async () => {
    const { owner, origin, destination, tasks, incoming, task } =
      await twoQuests();
    const second = await testData(owner).task(origin, "Listen to the podcast");
    await testData(owner).task(destination, "Review flashcards");
    await writeListContents(owner.id, origin.id, tasks.id, {
      kind: "recurring",
      id: task.id,
      cadence: "weekly",
    });
    await writeListContents(owner.id, origin.id, tasks.id, {
      kind: "check",
      id: task.id,
      checkedOff: true,
    });

    await expect(
      saveList(
        owner.id,
        origin.id,
        { name: "Practice", type: "task" },
        { listId: tasks.id, destination: destination.id },
      ),
    ).resolves.toMatchObject({ id: tasks.id, name: "Practice" });
    await expect(
      readListItemsNow(owner.id, origin.id, tasks.id),
    ).resolves.toStrictEqual([]);
    expect((await readLists(owner.id, destination.id)).at(-1)?.id).toBe(
      tasks.id,
    );
    await expect(
      readListItemsNow(owner.id, destination.id, tasks.id),
    ).resolves.toMatchObject([
      {
        id: task.id,
        taskNumber: 2,
        recurring: true,
        cadence: "weekly",
        checkedOff: true,
      },
      { id: second.id, taskNumber: 3 },
    ]);
    await expect(
      readListItemsNow(owner.id, destination.id, incoming.id),
    ).resolves.toMatchObject([{ text: "Review flashcards" }]);
  });

  test("a list can't move to a quest that has a list with its name", async () => {
    const { owner, origin, destination, tasks, incoming, task } =
      await twoQuests();

    await expect(
      saveList(
        owner.id,
        origin.id,
        { name: ` ${incoming.name.toUpperCase()} `, type: "task" },
        { listId: tasks.id, destination: destination.id },
      ),
    ).resolves.toStrictEqual({
      kind: "name-taken",
      questName: destination.name,
      listName: incoming.name,
    });
    expect((await readLists(owner.id, origin.id)).at(0)?.id).toBe(tasks.id);
    await expect(
      readListItemsNow(owner.id, origin.id, tasks.id),
    ).resolves.toMatchObject([{ id: task.id }]);
  });

  test("an imprint move can be undone and redone across both scroll versions", async () => {
    const { owner, origin, destination, tasks, incoming, task } =
      await twoQuests();
    const moved = await writeListContents(owner.id, origin.id, tasks.id, {
      kind: "move",
      id: task.id,
      destination: incoming.id,
      destinationQuest: destination.id,
    });

    expect(moved.result).toBe("saved");

    const destinationAfterMove = (
      await readLists(owner.id, destination.id)
    ).find(({ id }) => id === incoming.id);
    requireTestCondition(
      destinationAfterMove !== undefined,
      "The destination scroll was read",
    );

    const undone = await writeListContents(
      owner.id,
      destination.id,
      incoming.id,
      {
        kind: "undo",
        version: destinationAfterMove.version,
      },
    );

    expect(undone).toMatchObject({
      result: "saved",
      version: destinationAfterMove.version + 1,
    });
    await expect(
      readListItemsNow(owner.id, origin.id, tasks.id),
    ).resolves.toMatchObject([{ id: task.id, taskNumber: 1 }]);
    await expect(
      readListItemsNow(owner.id, destination.id, incoming.id),
    ).resolves.toStrictEqual([]);

    const sourceAfterUndo = (await readLists(owner.id, origin.id)).find(
      ({ id }) => id === tasks.id,
    );
    requireTestCondition(
      sourceAfterUndo !== undefined,
      "The source scroll was read",
    );
    const redone = await writeListContents(owner.id, origin.id, tasks.id, {
      kind: "redo",
      version: sourceAfterUndo.version,
    });

    expect(redone.result).toBe("saved");
    await expect(
      readListItemsNow(owner.id, origin.id, tasks.id),
    ).resolves.toStrictEqual([]);
    await expect(
      readListItemsNow(owner.id, destination.id, incoming.id),
    ).resolves.toMatchObject([{ id: task.id, taskNumber: 1 }]);
  });

  test("undo leaves a moved imprint in place after its destination changes", async () => {
    const { owner, origin, destination, tasks, incoming, task } =
      await twoQuests();
    await writeListContents(owner.id, origin.id, tasks.id, {
      kind: "move",
      id: task.id,
      destination: incoming.id,
      destinationQuest: destination.id,
    });
    const sourceAfterMove = (await readLists(owner.id, origin.id)).find(
      ({ id }) => id === tasks.id,
    );
    requireTestCondition(
      sourceAfterMove !== undefined,
      "The source scroll was read",
    );
    await writeListContents(owner.id, destination.id, incoming.id, {
      kind: "edit",
      id: task.id,
      text: "Buy the Portuguese phrasebook",
    });

    const staleUndo = await writeListContents(owner.id, origin.id, tasks.id, {
      kind: "undo",
      version: sourceAfterMove.version,
    });

    expect(staleUndo.result).toBe("unchanged");
    await expect(
      readListItemsNow(owner.id, origin.id, tasks.id),
    ).resolves.toStrictEqual([]);
    await expect(
      readListItemsNow(owner.id, destination.id, incoming.id),
    ).resolves.toMatchObject([
      { id: task.id, text: "Buy the Portuguese phrasebook" },
    ]);
  });
});
