import { describe, expect, test } from "vitest";
import type { User } from "@/accounts/users-store.ts";
import { changeQuestStatusAction } from "@/app/(stream)/(site)/(workspace)/quests/status-actions.ts";
import { readExperience } from "@/experience/experience-store.ts";
import { newPerformanceId } from "@/ids.ts";
import { readLists } from "@/lists/list-store.ts";
import {
  listPerformances,
  startPerformance,
} from "@/performances/performance-store.ts";
import type { QuestStatus, StatusActionState } from "@/quests/quest-status.ts";
import { changeQuestStatus } from "@/quests/quest-status-store.ts";
import { getQuest, type Quest } from "@/quests/store.ts";
import { QUEST_STATUS_COPY } from "@/ui/copy/quest-status.ts";
import {
  addInvitee,
  addMember,
  addRemovedMember,
} from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { formOf } from "../test-database/form-test-kit.ts";
import { signIn } from "../test-database/session-test-kit.ts";

const INVALID: StatusActionState = {
  kind: "invalid",
  message: QUEST_STATUS_COPY.failed,
};

// Asks, as the signed-in user, to move the quest from one status to
// another at the revision their page shows, as the quest panel and its Undo
// do.
function askStatus(
  quest: Quest,
  fromStatus: QuestStatus,
  toStatus: QuestStatus,
  revision: number,
): ReturnType<typeof changeQuestStatusAction> {
  return changeQuestStatusAction(
    { kind: "idle" },
    formOf({
      questId: quest.id,
      fromStatus,
      toStatus,
      revision: String(revision),
    }),
  );
}

describe("quest status", () => {
  test("use_case_change_quest_status", async () => {
    const [owner, member, outsider] = await Promise.all([
      testUser(),
      testUser(),
      testUser(),
    ]);
    const quest = await testData(owner).quest();
    const before = await readLists(owner.id, quest.id);
    await addMember(owner, quest.id, member);
    await signIn(member);
    const finished = await changeQuestStatusAction(
      { kind: "idle" },
      formOf({
        questId: quest.id,
        fromStatus: "active",
        toStatus: "completed",
        revision: "0",
      }),
    );

    expect(finished).toMatchObject({ kind: "saved", change: { revision: 1 } });
    expect((await getQuest(owner.id, quest.id))?.status).toBe("completed");
    await expect(readLists(member.id, quest.id)).resolves.toStrictEqual(before);
    await expect(getQuest(outsider.id, quest.id)).resolves.toBeUndefined();
    await expect(
      changeQuestStatus(member.id, {
        questId: quest.id,
        fromStatus: "completed",
        toStatus: "active",
        revision: 0,
      }),
    ).resolves.toBeUndefined();
  });

  test("use_case_restore_quest", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    const before = await readLists(owner.id, quest.id);
    await changeQuestStatus(owner.id, {
      questId: quest.id,
      fromStatus: "active",
      toStatus: "completed",
      revision: 0,
    });

    expect((await readExperience(owner.id)).counts["completing-quests"]).toBe(
      1,
    );

    await signIn(owner);

    await expect(
      changeQuestStatusAction(
        { kind: "idle" },
        formOf({
          questId: quest.id,
          fromStatus: "completed",
          toStatus: "active",
          revision: "1",
        }),
      ),
    ).resolves.toMatchObject({ kind: "saved", change: { revision: 2 } });
    await expect(readLists(owner.id, quest.id)).resolves.toStrictEqual(before);
    expect((await readExperience(owner.id)).counts["completing-quests"]).toBe(
      0,
    );
  });

  test("use_case_change_quest_status: Abandon keeps the work and earns nothing", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    const before = await readLists(owner.id, quest.id);
    await signIn(owner);

    await expect(
      askStatus(quest, "active", "abandoned", 0),
    ).resolves.toStrictEqual({
      kind: "saved",
      change: {
        questId: quest.id,
        fromStatus: "active",
        toStatus: "abandoned",
        revision: 1,
      },
      message: QUEST_STATUS_COPY.saved.abandoned,
    });
    await expect(getQuest(owner.id, quest.id)).resolves.toMatchObject({
      status: "abandoned",
      statusRevision: 1,
    });
    await expect(readLists(owner.id, quest.id)).resolves.toStrictEqual(before);
    expect((await readExperience(owner.id)).experience).toBe(0);

    await expect(
      askStatus(quest, "abandoned", "active", 1),
    ).resolves.toMatchObject({
      kind: "saved",
      change: { toStatus: "active", revision: 2 },
    });
    expect((await getQuest(owner.id, quest.id))?.status).toBe("active");
  });

  test("use_case_change_quest_status: Undo of a completion is refused once the quest is abandoned", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    await signIn(owner);
    const completed = await askStatus(quest, "active", "completed", 0);

    expect(completed).toMatchObject({ kind: "saved", change: { revision: 1 } });

    await expect(
      askStatus(quest, "completed", "abandoned", 1),
    ).resolves.toMatchObject({
      kind: "saved",
      change: { revision: 2 },
    });
    expect((await readExperience(owner.id)).counts["completing-quests"]).toBe(
      0,
    );

    // Undo sends the completion back: from Completed to Active at revision 1.
    await expect(
      askStatus(quest, "completed", "active", 1),
    ).resolves.toStrictEqual(INVALID);
    await expect(getQuest(owner.id, quest.id)).resolves.toMatchObject({
      status: "abandoned",
      statusRevision: 2,
    });
  });

  test.each([
    ["pending invitee", addInvitee],
    ["removed member", addRemovedMember],
    ["stranger", (): Promise<void> => Promise.resolve()],
  ] as const)(
    "use_case_change_quest_status: a %s's status change is invalid and changes nothing",
    async (_role, join) => {
      const [owner, outsider] = await Promise.all([testUser(), testUser()]);
      const quest = await testData(owner).quest();
      await join(owner, quest.id, outsider);
      await signIn(outsider);

      await expect(
        askStatus(quest, "active", "completed", 0),
      ).resolves.toStrictEqual(INVALID);
      await expect(
        askStatus(quest, "active", "abandoned", 0),
      ).resolves.toStrictEqual(INVALID);
      await expect(getQuest(owner.id, quest.id)).resolves.toMatchObject({
        status: "active",
        statusRevision: 0,
      });
      expect((await readExperience(outsider.id)).experience).toBe(0);
    },
  );

  test.each(["owner", "member"] as const)(
    "use_case_change_quest_status: the %s changes status during an active performance",
    async (role) => {
      const [owner, member] = await Promise.all([testUser(), testUser()]);
      const quest = await testData(owner).quest();
      await addMember(owner, quest.id, member);
      const users: Readonly<Record<typeof role, User>> = { owner, member };
      const [list] = await readLists(owner.id, quest.id);
      requireTestCondition(list !== undefined, "Missing list");
      const performance = await startPerformance(owner.id, quest.id, {
        id: newPerformanceId(),
        listId: list.id,
        riteId: "capture",
      });
      requireTestCondition(
        performance !== undefined,
        "The performance did not start",
      );
      await signIn(users[role]);

      await expect(
        askStatus(quest, "active", "completed", 0),
      ).resolves.toMatchObject({
        kind: "saved",
        change: { revision: 1 },
      });
      await expect(
        askStatus(quest, "completed", "active", 1),
      ).resolves.toMatchObject({
        kind: "saved",
        change: { revision: 2 },
      });
      await expect(
        askStatus(quest, "active", "abandoned", 2),
      ).resolves.toMatchObject({
        kind: "saved",
        change: { revision: 3 },
      });
      await expect(listPerformances(owner.id, quest.id)).resolves.toMatchObject(
        [{ id: performance.id, endedAt: null }],
      );
    },
  );
});
