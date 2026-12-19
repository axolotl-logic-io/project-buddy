// A shared timer link grants no access to the owner’s quest.
import { describe, expect, test } from "vitest";
import { getGrimoire } from "@/server/reads/grimoires/grimoire-reads.ts";
import { readCurrentTimer } from "@/server/reads/timer/current-timer-reads.ts";
import { startCurrentTimer } from "@/server/writes/timer/current-timer-store.ts";
import type { TimerSchedule } from "@/shared/domain/timer/schedule.ts";
import { timerPath } from "@/shared/presentation/timer/timer-path.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

describe("Timer schedule sharing", () => {
  test("keeps timer sharing separate from quest access", async () => {
    const [owner, guest] = await Promise.all([testUser(), testUser()]);
    const quest = await testData(owner).quest("Thesis chapter 3");
    const schedule: TimerSchedule = {
      workMinutes: 50,
      breakMinutes: 10,
      startMs: 0,
    };
    const link = timerPath(schedule);

    expect(link).toBe(
      `/timer/${schedule.workMinutes}/${schedule.breakMinutes}/${schedule.startMs}`,
    );
    expect(link).not.toContain(quest.id);
    await expect(getGrimoire(guest.id, quest.id)).resolves.toBeUndefined();
  });
});

describe("Current timer", () => {
  test("a new schedule expires the account timer read and keeps the previous sprint interval", async () => {
    const [user, guest] = await Promise.all([testUser(), testUser()]);
    const first = { workMinutes: 25, breakMinutes: 5 };
    const second = { workMinutes: 50, breakMinutes: 10 };
    const startMs = Date.parse("2026-12-12T09:00:00Z");
    const nextMs = Date.parse("2026-12-12T09:12:00Z");
    await startCurrentTimer(user.id, first, false, () => startMs);

    await expect(
      writeExpiresRead(
        () => readCurrentTimer(user.id),
        () => startCurrentTimer(user.id, second, true, () => nextMs),
      ),
    ).resolves.toBe(true);
    await expect(readCurrentTimer(user.id)).resolves.toStrictEqual({
      revision: 2,
      history: [
        { schedule: { ...first, startMs }, fromMs: startMs, untilMs: nextMs },
        { schedule: { ...second, startMs: 0 }, fromMs: nextMs },
      ],
    });
    await expect(readCurrentTimer(guest.id)).resolves.toStrictEqual({
      revision: 0,
      history: [],
    });
  });
});
