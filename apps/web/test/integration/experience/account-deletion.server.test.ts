import { eq, sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { getDb, inTransaction } from "@/server/infrastructure/db/client.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import { readExperience } from "@/server/writes/experience/experience-store.ts";
import type { UserId } from "@/shared/domain/ids.ts";
import { addMember } from "../../support/grimoires/grimoire-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import {
  testData,
  writeAndReadPassage,
} from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";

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
  test.each([
    { role: "owner", undoRole: "member", expected: { result: "missing" } },
    {
      role: "member",
      undoRole: "owner",
      expected: {
        result: "saved",
        list: { spells: [{ checkedOff: true }] },
      },
    },
  ] as const)(
    "undo can race with deleting the $role who earned the check-off",
    async ({ role, undoRole, expected }) => {
      const owner = await testUser();
      const member = await testUser();
      const quest = await testData(owner).quest();
      await addMember(owner, quest.id, member);
      const [list] = await readPassages(owner.id, quest.id);
      requireTestCondition(list !== undefined, "Missing list");
      const added = await writeAndReadPassage(owner.id, quest.id, list.id, {
        kind: "add",
        text: "Mix the glaze",
      });
      const task = added.list?.spells[0];
      requireTestCondition(task !== undefined, "Missing task");
      const grimoireActors = { owner, member };
      const { [role]: earner, [undoRole]: undoer } = grimoireActors;
      await writeAndReadPassage(earner.id, quest.id, list.id, {
        kind: "check",
        id: task.id,
        checkedOff: true,
      });
      const unchecked = await writeAndReadPassage(
        undoer.id,
        quest.id,
        list.id,
        {
          kind: "check",
          id: task.id,
          checkedOff: false,
        },
      );
      const version = unchecked.list?.version;
      requireTestCondition(version !== undefined, "Missing version to undo");

      const [deletion, undo] = await deleteWhileWriting(earner.id, () =>
        writeAndReadPassage(undoer.id, quest.id, list.id, {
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
});
