// Who else follows a timer schedule, against the test database: each
// account's reports, counted for others on the same schedule until they
// expire.
import { eq } from "drizzle-orm";
import { describe, expect, test, vi } from "vitest";
import type { User } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { timerPresence } from "@/db/tables/timer-presence.ts";
import type { UserId } from "@/ids.ts";
import { TIMER_PRESENCE_EXPIRY_MS } from "@/timer/presence.ts";
import { reportTimerPresenceAction } from "@/timer/presence-action.ts";
import { reportTimerPresence } from "@/timer/presence-store.ts";
import { LONGEST_MINUTES, type TimerSchedule } from "@/timer/schedule.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { spyOnErrorLog } from "../errors/error-log-spy.ts";
import { signIn } from "../test-database/session-test-kit.ts";
import { deleteAccount } from "../test-database/two-users-test-kit.ts";

const afterAuthentication = vi.hoisted(() =>
  vi.fn<(user: User) => Promise<void>>(),
);
vi.mock(import("@/accounts/users-store.ts"), async (importOriginal) => {
  const accounts = await importOriginal();
  return {
    ...accounts,
    readSessionUser: async (
      id: UserId,
      epoch: number,
    ): Promise<User | undefined> => {
      const user = await accounts.readSessionUser(id, epoch);
      if (user !== undefined) {
        await afterAuthentication(user);
      }
      return user;
    },
  };
});

// How far back a test's own schedule may start: about 11 days.
const START_SPREAD_MS = 1_000_000_000;
const SIGNED_BIGINT_VALUE_BITS = 63;

// A schedule no other test reports on, so counts are this test's alone.
function ownSchedule(
  durations: Pick<TimerSchedule, "workMinutes" | "breakMinutes"> = {
    workMinutes: 50,
    breakMinutes: 10,
  },
): TimerSchedule {
  return {
    ...durations,
    startMs: Date.now() - Math.floor(Math.random() * START_SPREAD_MS),
  };
}

const NOW = new Date();

// now, moved by ms.
function later(ms: number): Date {
  return new Date(NOW.getTime() + ms);
}

describe("use_case_timer_see_others", () => {
  test("counts other accounts on the same schedule, once each, but not the caller or another schedule", async () => {
    const [a, b, c] = await Promise.all([testUser(), testUser(), testUser()]);
    const schedule = ownSchedule();
    const otherDurations = { ...schedule, breakMinutes: 15 } as const;
    const otherStart = { ...schedule, startMs: schedule.startMs + 1 };

    await expect(reportTimerPresence(a.id, schedule, NOW)).resolves.toBe(0);
    await expect(reportTimerPresence(b.id, schedule, NOW)).resolves.toBe(1);
    // B's second tab counts once.
    await expect(reportTimerPresence(b.id, schedule, NOW)).resolves.toBe(1);
    await expect(reportTimerPresence(c.id, otherDurations, NOW)).resolves.toBe(
      0,
    );
    await expect(reportTimerPresence(c.id, otherStart, NOW)).resolves.toBe(0);

    await expect(reportTimerPresence(a.id, schedule, later(1))).resolves.toBe(
      1,
    );
  });

  test("stops counting a report once it expires, and counts it again after a new one", async () => {
    const [a, b] = await Promise.all([testUser(), testUser()]);
    const schedule = ownSchedule();
    await reportTimerPresence(b.id, schedule, NOW);
    const expired = later(TIMER_PRESENCE_EXPIRY_MS + 1);
    const renewed = later(TIMER_PRESENCE_EXPIRY_MS + 2);

    await expect(
      reportTimerPresence(a.id, schedule, later(TIMER_PRESENCE_EXPIRY_MS)),
    ).resolves.toBe(1);
    await expect(reportTimerPresence(a.id, schedule, expired)).resolves.toBe(0);

    await reportTimerPresence(b.id, schedule, renewed);

    await expect(reportTimerPresence(a.id, schedule, renewed)).resolves.toBe(1);
  });

  test("the signed-in user's report answers the count, or unavailable for a request that names no schedule", async () => {
    const [a, b] = await Promise.all([testUser(), testUser()]);
    const schedule = ownSchedule({ workMinutes: 25, breakMinutes: 15 });
    await reportTimerPresence(b.id, schedule, new Date());
    await signIn(a);

    await expect(reportTimerPresenceAction(schedule)).resolves.toStrictEqual({
      kind: "count",
      others: 1,
    });
    await expect(
      reportTimerPresenceAction({ ...schedule, workMinutes: 0 }),
    ).resolves.toStrictEqual({ kind: "unavailable" });
    await expect(reportTimerPresenceAction("quest")).resolves.toStrictEqual({
      kind: "unavailable",
    });
  });

  test.each([
    { workMinutes: 52, breakMinutes: 7 },
    { workMinutes: LONGEST_MINUTES, breakMinutes: LONGEST_MINUTES },
  ])(
    "counts others on a fine-tuned schedule of work $workMinutes and break $breakMinutes",
    async (durations) => {
      const [a, b] = await Promise.all([testUser(), testUser()]);
      const schedule = ownSchedule(durations);
      await reportTimerPresence(b.id, schedule, new Date());
      await signIn(a);

      await expect(reportTimerPresenceAction(schedule)).resolves.toStrictEqual({
        kind: "count",
        others: 1,
      });
    },
  );

  test("a report already authenticated adds no presence after account deletion", async () => {
    const user = await testUser();
    await signIn(user);
    afterAuthentication.mockImplementationOnce(deleteAccount);
    const errorLog = spyOnErrorLog();
    try {
      await expect(
        reportTimerPresenceAction(ownSchedule()),
      ).resolves.toStrictEqual({
        kind: "unavailable",
      });
      await expect(
        getDb()
          .select()
          .from(timerPresence)
          .where(eq(timerPresence.userId, user.id)),
      ).resolves.toStrictEqual([]);
      expect(errorLog).not.toHaveBeenCalled();
    } finally {
      afterAuthentication.mockReset();
      errorLog.mockRestore();
    }
  });

  test("an unexpected PostgreSQL error when saving presence is reported", async () => {
    const user = await testUser();
    const schedule: TimerSchedule = {
      ...ownSchedule(),
      startMs: 2 ** SIGNED_BIGINT_VALUE_BITS,
    };
    const errorLog = spyOnErrorLog();
    try {
      await expect(
        reportTimerPresence(user.id, schedule, NOW),
      ).rejects.toMatchObject({
        errorCase: "database-query-failed",
      });
      expect(errorLog).toHaveBeenCalledExactlyOnceWith(
        "[app-error] database-query-failed in reportTimerPresence",
        expect.stringContaining('"code":"22003"'),
      );
    } finally {
      errorLog.mockRestore();
    }
  });
});
