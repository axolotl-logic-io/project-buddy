import { describe, expect, test } from "vitest";
import { readGrimoireEntries } from "@/server/reads/grimoires/grimoire-index-store.ts";
import { readLibraryPins } from "@/server/reads/library/library-pin-reads.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import {
  changeGrimoireStatus,
  ensureLife,
  LIFE_NAME,
  listGrimoires,
} from "@/server/writes/grimoires/store.ts";
import { pinLibraryGrimoire } from "@/server/writes/library/library-pin-writes.ts";
import { savePassage } from "@/server/writes/passages/passage-store.ts";
import { writePassageContents } from "@/server/writes/passages/spell-store.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import type { Grimoire } from "@/shared/contracts/grimoires/grimoire.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import type { PassageId } from "@/shared/domain/passages/passage.ts";
import { addMember } from "../../support/grimoires/grimoire-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

// The user's Life, made if they have none.
async function lifeOf(user: User): Promise<Grimoire> {
  await ensureLife(user.id);
  const life = (await listGrimoires(user.id)).find((quest) => quest.life);
  if (life === undefined) {
    throw new Error("No Life was made");
  }
  return life;
}

// The quest's Tasks list.
async function tasksOf(user: User, quest: Grimoire): Promise<PassageId> {
  const [tasks] = await readPassages(user.id, quest.id);
  if (tasks === undefined) {
    throw new Error("The quest has no Tasks list");
  }
  return tasks.id;
}

async function checkOff(
  user: User,
  quest: Grimoire,
  task: Spell,
): Promise<void> {
  await writePassageContents(user.id, quest.id, await tasksOf(user, quest), {
    kind: "check",
    id: task.id,
    checkedOff: true,
  });
}

describe("use_case_life", () => {
  test("each user gets one Life with Tasks, Ideas and Prophecies, however often it is asked for", async () => {
    const user = await testUser();

    await Promise.all([ensureLife(user.id), ensureLife(user.id)]);
    await ensureLife(user.id);

    const quests = await listGrimoires(user.id);

    expect(quests).toMatchObject([
      { name: LIFE_NAME, life: true, status: "active" },
    ]);

    const [life] = quests;
    requireTestCondition(life !== undefined, "No Life was made");

    expect(
      (await readPassages(user.id, life.id)).map(({ name, type }) => ({
        name,
        type,
      })),
    ).toStrictEqual([
      { name: "Tasks", type: "task" },
      { name: "Ideas", type: "plain" },
      { name: "Prophecies", type: "date" },
    ]);
  });

  test("pins new Life and keeps it unpinned after the user removes the pin", async () => {
    const user = await testUser();
    function read(): ReturnType<typeof readLibraryPins> {
      return readLibraryPins(user.id);
    }

    await expect(
      writeExpiresRead(read, () => ensureLife(user.id)),
    ).resolves.toBe(true);

    const life = await lifeOf(user);

    await expect(read()).resolves.toStrictEqual([
      { id: life.id, row: null, shownPassageIds: null },
    ]);

    await pinLibraryGrimoire(user.id, life.id, false);
    await ensureLife(user.id);

    await expect(read()).resolves.toStrictEqual([]);
  });

  test("refuses to complete Life", async () => {
    const user = await testUser();
    const life = await lifeOf(user);

    await expect(
      changeGrimoireStatus(user.id, life.id, "deleted"),
    ).resolves.toBe(false);
    expect((await lifeOf(user)).status).toBe("active");
  });
});

describe("use_case_view_library", () => {
  test("counts passages in the grimoires open to the reader", async () => {
    const owner = await testUser();
    const member = await testUser();
    const data = testData(owner);
    const shared = await data.quest("Garden");
    await data.quest("Private notes");
    await addMember(owner, shared.id, member);
    function read(): ReturnType<typeof readGrimoireEntries> {
      return readGrimoireEntries(member.id);
    }
    const before = await read();
    const [entry] = before;
    requireTestCondition(
      entry !== undefined,
      "The member can read the shared grimoire",
    );

    expect(
      before.map(({ quest, passageCount }) => ({ id: quest.id, passageCount })),
    ).toStrictEqual([
      {
        id: shared.id,
        passageCount: (await readPassages(owner.id, shared.id)).length,
      },
    ]);
    await expect(
      writeExpiresRead(read, () =>
        savePassage(owner.id, shared.id, { name: "Planting", type: "plain" }),
      ),
    ).resolves.toBe(true);
    expect(
      (await read()).map(({ passageCount }) => passageCount),
    ).toStrictEqual([entry.passageCount + 1]);
  });

  test("lists each grimoire with its open tasks, newest activity first", async () => {
    const user = await testUser();
    const older = await testData(user).quest("Older");
    const newer = await testData(user).quest("Newer");
    const done = await testData(user).task(older, "Prune");
    await testData(user).task(older, "Plant");
    await checkOff(user, older, done);

    const entries = await readGrimoireEntries(user.id);

    expect(
      entries.map(({ quest, openTasks }) => ({ id: quest.id, openTasks })),
    ).toStrictEqual([
      { id: older.id, openTasks: 1 },
      { id: newer.id, openTasks: 0 },
    ]);
  });
});
