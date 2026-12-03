import { eq, sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { getDb, inTransaction } from "@/db/client.ts";
import { users } from "@/db/tables/users.ts";
import { readExperience } from "@/experience/experience-store.ts";
import { newPerformanceId, type UserId } from "@/ids.ts";
import { writeListContents } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import {
  PERFORMANCE_MESSAGE,
  sendMessage,
  startPerformance,
} from "@/performances/performance-store.ts";
import { addMember } from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { spyOnErrorLog } from "../errors/error-log-spy.ts";

const LOCK_DEADLINE_MS = 10_000;

// Observe PostgreSQL's wait graph before letting the deletion continue.
// Each query checks the lock directly. The deadline only fails the test.
async function waitForWriter(
  blocker: number,
  deadline: AbortSignal,
): Promise<void> {
  if (deadline.aborted) {
    throw new Error("The write never waited for the account lock");
  }
  const { rows } = await getDb().execute(sql`
    select pid from pg_stat_activity
    where datname = current_database() and wait_event_type = 'Lock'
      and ${blocker} = any(pg_blocking_pids(pid))
  `);
  if (rows.length === 0) {
    return waitForWriter(blocker, deadline);
  }
}

function deleteWhileWriting<Result>(
  user: UserId,
  write: () => Promise<Result>,
): Promise<[PromiseSettledResult<void>, PromiseSettledResult<Result>]> {
  const locked = Promise.withResolvers<void>();
  const deletion = inTransaction(async (tx) => {
    await tx.execute(sql`set local statement_timeout = '10s'`);
    const {
      rows: [account],
    } = await tx.execute<{ pid: number }>(sql`
      select pg_backend_pid() as pid from users
      where id = ${user} for update
    `);
    if (account === undefined) {
      throw new Error("Missing account to delete");
    }
    locked.resolve();
    await waitForWriter(account.pid, AbortSignal.timeout(LOCK_DEADLINE_MS));
    await tx.delete(users).where(eq(users.id, user));
  });
  const writing = Promise.race([locked.promise, deletion]).then(write);
  return Promise.allSettled([deletion, writing]);
}

describe("account deletion", () => {
  test("deleting an account succeeds while a performance message earns experience", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    const [list] = await readLists(owner.id, quest.id);
    requireTestCondition(list !== undefined, "Missing list");
    const performance = await startPerformance(owner.id, quest.id, {
      id: newPerformanceId(),
      listId: list.id,
      riteId: "capture",
    });
    requireTestCondition(performance !== undefined, "Missing performance");
    const message = PERFORMANCE_MESSAGE.parse({
      id: crypto.randomUUID(),
      performanceId: performance.id,
      text: "Mix the glaze",
    });

    await expect(
      deleteWhileWriting(owner.id, () =>
        sendMessage(owner.id, quest.id, message),
      ),
    ).resolves.toStrictEqual([
      { status: "fulfilled", value: undefined },
      { status: "fulfilled", value: undefined },
    ]);
    await expect(readLists(owner.id, quest.id)).resolves.toStrictEqual([]);
    expect((await readExperience(owner.id)).experience).toBe(0);
  });

  test.each([
    { role: "owner", undoRole: "member", expected: { result: "missing" } },
    {
      role: "member",
      undoRole: "owner",
      expected: {
        result: "saved",
        list: { listItems: [{ checkedOff: true }] },
      },
    },
  ] as const)(
    "undo can race with deleting the $role who earned the check-off",
    async ({ role, undoRole, expected }) => {
      const owner = await testUser();
      const member = await testUser();
      const quest = await testData(owner).quest();
      await addMember(owner, quest.id, member);
      const [list] = await readLists(owner.id, quest.id);
      requireTestCondition(list !== undefined, "Missing list");
      const added = await writeListContents(owner.id, quest.id, list.id, {
        kind: "add",
        text: "Mix the glaze",
      });
      const task = added.list?.listItems[0];
      requireTestCondition(task !== undefined, "Missing task");
      const questActors = { owner, member };
      const { [role]: earner, [undoRole]: undoer } = questActors;
      await writeListContents(earner.id, quest.id, list.id, {
        kind: "check",
        id: task.id,
        checkedOff: true,
      });
      const unchecked = await writeListContents(undoer.id, quest.id, list.id, {
        kind: "check",
        id: task.id,
        checkedOff: false,
      });
      const version = unchecked.list?.version;
      requireTestCondition(version !== undefined, "Missing version to undo");

      const [deletion, undo] = await deleteWhileWriting(earner.id, () =>
        writeListContents(undoer.id, quest.id, list.id, {
          kind: "undo",
          version,
        }),
      );

      expect(deletion).toStrictEqual({ status: "fulfilled", value: undefined });
      expect(undo).toMatchObject({ status: "fulfilled", value: expected });
      expect((await readExperience(earner.id)).experience).toBe(0);
      expect((await readExperience(undoer.id)).counts["checking-off"]).toBe(0);
    },
  );

  test("a database fault still rolls back the experience earned by a message", async () => {
    const owner = await testUser();
    const member = await testUser();
    const quest = await testData(owner).quest();
    await addMember(owner, quest.id, member);
    const [list] = await readLists(owner.id, quest.id);
    requireTestCondition(list !== undefined, "Missing list");
    const performance = await startPerformance(owner.id, quest.id, {
      id: newPerformanceId(),
      listId: list.id,
      riteId: "capture",
    });
    requireTestCondition(performance !== undefined, "Missing performance");
    const message = PERFORMANCE_MESSAGE.parse({
      id: crypto.randomUUID(),
      performanceId: performance.id,
      text: "Mix the glaze",
    });

    await expect(
      sendMessage(owner.id, quest.id, message),
    ).resolves.toMatchObject({
      added: 1,
    });

    // The message id belongs to the owner's message. It is not a retry of
    // the member's own message, and the insert fails the primary key check.
    const errorLog = spyOnErrorLog();
    try {
      await expect(
        sendMessage(member.id, quest.id, message),
      ).rejects.toMatchObject({
        errorCase: "database-query-failed",
        cause: { cause: { code: "23505" } },
      });
      expect(errorLog).toHaveBeenCalledTimes(1);
      expect((await readExperience(member.id)).experience).toBe(0);
      expect((await readExperience(owner.id)).experience).toBe(1);
    } finally {
      errorLog.mockRestore();
    }
  });
});
