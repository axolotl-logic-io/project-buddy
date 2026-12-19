// Kept reads of a shared quest against the test database
// (src/server/infrastructure/db/read-cache.ts). A change one person makes expires what every
// other person it is open to has kept of it, so each sees it on their next
// render: a member's task in the owner's lists, the owner's rename in the
// member's Quests, a removal or invitation in the reader's own Quests, a
// name in the Members tab, and the owner's day in every member's counts.
// Reads that count today are kept no later than the next midnight.

import { describe, expect, test } from "vitest";
import { readGrimoireEntries } from "@/server/reads/grimoires/grimoire-index-store.ts";
import { getGrimoire } from "@/server/reads/grimoires/grimoire-reads.ts";
import {
  listGrimoirePeople,
  listPendingGrimoires,
} from "@/server/reads/grimoires/membership-reads.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import { readSpellsNow } from "@/server/reads/passages/spell-reads.ts";
import { readStreakGrimoires } from "@/server/reads/streaks/streak-reads.ts";
import {
  saveTimeZone,
  saveUserName,
} from "@/server/writes/accounts/users-store.ts";
import { readExperience } from "@/server/writes/experience/experience-store.ts";
import { removeFromGrimoire } from "@/server/writes/grimoires/membership-store.ts";
import {
  listGrimoires,
  renameGrimoire,
} from "@/server/writes/grimoires/store.ts";
import { writePassageContents } from "@/server/writes/passages/spell-store.ts";
import type { Grimoire } from "@/shared/contracts/grimoires/grimoire.ts";
import { GRIMOIRE_NAME } from "@/shared/domain/grimoires/grimoire-name.ts";
import type { UserId } from "@/shared/domain/ids.ts";
import type { PassageId } from "@/shared/domain/passages/passage.ts";
import {
  addInvitee,
  addMember,
} from "../../support/grimoires/grimoire-members-test-kit.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import {
  type CacheLifeProfile,
  lifetimesOf,
  writeExpiresRead,
} from "../test-database/read-cache-test-kit.ts";

const SECONDS_IN_A_DAY = 86_400;
const GRIMOIRES_OVER_TAG_LIMIT = 128;

// The Tasks list of the quest, as user reads it.
async function tasksPassageOf(
  user: UserId,
  quest: Grimoire,
): Promise<PassageId> {
  const [tasks] = await readPassages(user, quest.id);
  if (tasks === undefined) {
    throw new Error("The quest has no Tasks list");
  }
  return tasks.id;
}

// Whether the lifetime ends within a day, as one kept to midnight does.
function endsByTomorrow(profile: CacheLifeProfile): boolean {
  if (typeof profile !== "object") {
    return false;
  }
  return profile.expire !== undefined && profile.expire <= SECONDS_IN_A_DAY;
}

describe("a shared quest's kept reads", () => {
  test("a member's task expires the owner's lists and Quests", async () => {
    const [owner, member] = [await testUser(), await testUser()];
    const quest = await testData(owner).quest("Fox den");
    await addMember(owner, quest.id, member);
    const listId = await tasksPassageOf(member.id, quest);

    await expect(
      writeExpiresRead(
        () =>
          Promise.all([
            readSpellsNow(owner.id, quest.id, listId),
            readGrimoireEntries(owner.id),
          ]),
        () =>
          writePassageContents(member.id, quest.id, listId, {
            kind: "add",
            text: "Sweep",
          }),
      ),
    ).resolves.toBe(true);
    expect(
      (await readSpellsNow(owner.id, quest.id, listId)).map(({ text }) => text),
    ).toStrictEqual(["Sweep"]);
  });

  test("the owner's rename expires the member's quest and Quests", async () => {
    const [owner, member] = [await testUser(), await testUser()];
    const quest = await testData(owner).quest("Fox den");
    await addMember(owner, quest.id, member);

    await expect(
      writeExpiresRead(
        () =>
          Promise.all([
            getGrimoire(member.id, quest.id),
            listGrimoires(member.id),
          ]),
        () =>
          renameGrimoire(owner.id, quest.id, GRIMOIRE_NAME.parse("Owl roost")),
      ),
    ).resolves.toBe(true);
    expect((await getGrimoire(member.id, quest.id))?.name).toBe("Owl roost");
  });

  test("a removal expires the removed member's reads, which then find nothing", async () => {
    const [owner, member] = [await testUser(), await testUser()];
    const quest = await testData(owner).quest("Fox den");
    await addMember(owner, quest.id, member);
    const listId = await tasksPassageOf(member.id, quest);

    await expect(
      writeExpiresRead(
        () =>
          Promise.all([
            getGrimoire(member.id, quest.id),
            listGrimoires(member.id),
            readSpellsNow(member.id, quest.id, listId),
          ]),
        () =>
          removeFromGrimoire(owner.id, {
            questId: quest.id,
            person: member.id,
          }),
      ),
    ).resolves.toBe(true);
    await expect(getGrimoire(member.id, quest.id)).resolves.toBeUndefined();
    expect((await listGrimoires(member.id)).map(({ id }) => id)).not.toContain(
      quest.id,
    );
    await expect(
      readSpellsNow(member.id, quest.id, listId),
    ).resolves.toStrictEqual([]);
  });

  test("a removal expires Quests for a member with more quests than cache tags", async () => {
    const [owner, member] = [await testUser(), await testUser()];
    const quest = await testData(owner).quest("Fox den");
    await addMember(owner, quest.id, member);
    await Promise.all(
      Array.from({ length: GRIMOIRES_OVER_TAG_LIMIT }, () =>
        testData(member).quest(),
      ),
    );

    await expect(
      writeExpiresRead(
        () => listGrimoires(member.id),
        () =>
          renameGrimoire(owner.id, quest.id, GRIMOIRE_NAME.parse("Owl roost")),
      ),
    ).resolves.toBe(true);
    await expect(
      writeExpiresRead(
        () => listGrimoires(member.id),
        () =>
          removeFromGrimoire(owner.id, {
            questId: quest.id,
            person: member.id,
          }),
      ),
    ).resolves.toBe(true);
    expect((await listGrimoires(member.id)).map(({ id }) => id)).not.toContain(
      quest.id,
    );
  });

  test("an invitation expires the invitee's pending quests, and opens nothing else", async () => {
    const [owner, invitee] = [await testUser(), await testUser()];
    const quest = await testData(owner).quest("Fox den");

    await expect(
      writeExpiresRead(
        () => listPendingGrimoires(invitee.id),
        () => addInvitee(owner, quest.id, invitee),
      ),
    ).resolves.toBe(true);
    expect(
      (await listPendingGrimoires(invitee.id)).map(({ questId }) => questId),
    ).toStrictEqual([quest.id]);
    await expect(getGrimoire(invitee.id, quest.id)).resolves.toBeUndefined();
    await expect(
      listGrimoirePeople(invitee.id, quest.id),
    ).resolves.toBeUndefined();
  });

  test("a member's new name expires the owner's Members tab", async () => {
    const [owner, member] = [await testUser(), await testUser()];
    const quest = await testData(owner).quest("Fox den");
    await addMember(owner, quest.id, member);

    await expect(
      writeExpiresRead(
        () => listGrimoirePeople(owner.id, quest.id),
        () => saveUserName(member.id, "Wren"),
      ),
    ).resolves.toBe(true);
    expect(
      (await listGrimoirePeople(owner.id, quest.id))?.members.map(
        ({ displayName }) => displayName,
      ),
    ).toStrictEqual(["Wren"]);
  });

  test("the owner's time zone expires the member's counts of today", async () => {
    const [owner, member] = [await testUser(), await testUser()];
    const quest = await testData(owner).quest("Fox den");
    await addMember(owner, quest.id, member);

    await expect(
      writeExpiresRead(
        () =>
          Promise.all([
            readGrimoireEntries(member.id),
            readStreakGrimoires(member.id),
          ]),
        () => saveTimeZone(owner.id, "Asia/Tokyo"),
      ),
    ).resolves.toBe(true);
  });

  test("taking back a check-off expires the experience of whoever gained it", async () => {
    const [owner, member] = [await testUser(), await testUser()];
    const quest = await testData(owner).quest("Fox den");
    await addMember(owner, quest.id, member);
    const task = await testData(owner).task(quest, "Sweep");
    const listId = await tasksPassageOf(owner.id, quest);
    await writePassageContents(member.id, quest.id, listId, {
      kind: "check",
      id: task.id,
      checkedOff: true,
    });

    await expect(
      writeExpiresRead(
        () => readExperience(member.id),
        () =>
          writePassageContents(owner.id, quest.id, listId, {
            kind: "check",
            id: task.id,
            checkedOff: false,
          }),
      ),
    ).resolves.toBe(true);
    expect((await readExperience(member.id)).counts["checking-off"]).toBe(0);
  });

  test("reads that count today are kept no later than the next midnight", async () => {
    const [owner, member] = [await testUser(), await testUser()];
    const quest = await testData(owner).quest("Fox den");
    await addMember(owner, quest.id, member);

    const lifetimes = await lifetimesOf(() =>
      Promise.all([
        readGrimoireEntries(member.id),
        readStreakGrimoires(member.id),
      ]),
    );

    expect(lifetimes).toHaveLength(2);
    expect(lifetimes.every(endsByTomorrow)).toBe(true);
  });
});
