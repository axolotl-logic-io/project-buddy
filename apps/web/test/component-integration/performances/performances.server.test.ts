import { describe, expect, test } from "vitest";
import { newPerformanceId } from "@/ids.ts";
import { readListItemsNow } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import {
  sendMessageAction,
  startPerformanceAction,
  stopPerformanceAction,
} from "@/performances/performance-actions.ts";
import {
  listPerformances,
  readPerformanceMessages,
} from "@/performances/performance-store.ts";
import { QUEST_NAME } from "@/quests/quest-name.ts";
import { createQuest } from "@/quests/store.ts";
import { PERFORMANCE_COPY } from "@/ui/copy/performances.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { signIn } from "../test-database/session-test-kit.ts";

async function setup(): Promise<{
  user: Awaited<ReturnType<typeof testUser>>;
  questId: Parameters<typeof readLists>[1];
  lists: Awaited<ReturnType<typeof readLists>>;
}> {
  const user = await testUser();
  const { id: questId } = await createQuest(
    user.id,
    QUEST_NAME.parse("Workshop"),
  );
  await signIn(user);
  return { user, questId, lists: await readLists(user.id, questId) };
}

describe("performances", () => {
  test("use_case_perform_rite", async () => {
    const {
      user,
      questId,
      lists: [tasks, ideas],
    } = await setup();
    requireTestCondition(
      tasks !== undefined && ideas !== undefined,
      "The quest has no starting lists",
    );

    await expect(
      startPerformanceAction({
        id: newPerformanceId(),
        questId,
        listId: ideas.id,
        riteId: "capture",
      }),
    ).resolves.toBeUndefined();

    const [first] = await listPerformances(user.id, questId);
    requireTestCondition(first !== undefined, "The performance was not saved");

    expect(first).toMatchObject({
      rite: { name: "Capture" },
      listId: ideas.id,
      endedAt: null,
    });

    const message = {
      questId,
      performanceId: first.id,
      id: crypto.randomUUID(),
      text: "Try a paper prototype",
    };
    await Promise.all([sendMessageAction(message), sendMessageAction(message)]);

    await expect(
      readListItemsNow(user.id, questId, ideas.id),
    ).resolves.toMatchObject([{ text: message.text }]);
    await expect(
      readPerformanceMessages(user.id, first.id),
    ).resolves.toMatchObject([{ text: message.text, added: 1 }]);

    await expect(
      startPerformanceAction({
        id: newPerformanceId(),
        questId,
        listId: tasks.id,
        riteId: "brainstorm",
      }),
    ).resolves.toBeUndefined();

    const [second, ended] = await listPerformances(user.id, questId);
    requireTestCondition(
      second !== undefined && ended !== undefined,
      "The performances were not listed",
    );

    expect(second).toMatchObject({
      rite: { name: "Brainstorm" },
      listId: tasks.id,
      endedAt: null,
    });
    expect(ended).toMatchObject({
      id: first.id,
      closing: "Capture ends. 1 imprint added.",
    });
    await expect(
      stopPerformanceAction({ questId, performanceId: second.id }),
    ).resolves.toBeUndefined();
    expect(
      (await listPerformances(user.id, questId)).every(
        ({ endedAt }) => endedAt !== null,
      ),
    ).toBe(true);
  });

  test("a start with an existing id leaves the active performance in place", async () => {
    const {
      user,
      questId,
      lists: [list],
    } = await setup();
    requireTestCondition(list !== undefined, "The quest has no starting lists");
    const id = newPerformanceId();
    const request = { id, questId, listId: list.id, riteId: "capture" };

    await expect(startPerformanceAction(request)).resolves.toBeUndefined();

    await expect(
      startPerformanceAction({ ...request, riteId: "brainstorm" }),
    ).resolves.toBe(PERFORMANCE_COPY.unavailable);
    await expect(listPerformances(user.id, questId)).resolves.toMatchObject([
      { id, endedAt: null, rite: { name: "Capture" } },
    ]);
  });

  test("a stopped performance keeps its messages, and a stranger reads none", async () => {
    const {
      user,
      questId,
      lists: [list],
    } = await setup();
    requireTestCondition(list !== undefined, "The quest has no starting lists");
    await startPerformanceAction({
      id: newPerformanceId(),
      questId,
      listId: list.id,
      riteId: "capture",
    });
    const [performance] = await listPerformances(user.id, questId);
    requireTestCondition(
      performance !== undefined,
      "The performance was not saved",
    );
    const first = {
      questId,
      performanceId: performance.id,
      id: crypto.randomUUID(),
      text: "Prepare materials",
    };

    await expect(sendMessageAction(first)).resolves.toBeUndefined();
    await expect(
      stopPerformanceAction({ questId, performanceId: performance.id }),
    ).resolves.toBeUndefined();
    await expect(
      sendMessageAction({ ...first, id: crypto.randomUUID() }),
    ).resolves.toBe("Start a performance to send a message.");
    await expect(
      readPerformanceMessages(user.id, performance.id),
    ).resolves.toMatchObject([
      { text: first.text, added: 1, author: "Quest member" },
    ]);

    const stranger = await testUser();

    await expect(listPerformances(stranger.id, questId)).resolves.toStrictEqual(
      [],
    );
    await expect(
      readPerformanceMessages(stranger.id, performance.id),
    ).resolves.toStrictEqual([]);
  });
});
