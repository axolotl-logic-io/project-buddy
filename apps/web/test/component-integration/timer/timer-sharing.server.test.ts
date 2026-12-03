// The shared timer schedule and presence action give a guest no quest access.
import { describe, expect, test } from "vitest";
import { getQuest } from "@/quests/store.ts";
import { reportTimerPresenceAction } from "@/timer/presence-action.ts";
import { reportTimerPresence } from "@/timer/presence-store.ts";
import { type TimerSchedule, timerPath } from "@/timer/schedule.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { signIn } from "../test-database/session-test-kit.ts";

// A schedule no other test reports on: a start of its own.
function ownSchedule(): TimerSchedule {
  const [offset = 0] = crypto.getRandomValues(new Uint32Array(1));
  return { workMinutes: 50, breakMinutes: 10, startMs: Date.now() - offset };
}

describe("Timer schedule sharing", () => {
  test("keeps timer sharing separate from quest access", async () => {
    const [owner, guest] = await Promise.all([testUser(), testUser()]);
    const quest = await testData(owner).quest("Thesis chapter 3");
    const schedule = ownSchedule();
    await reportTimerPresence(owner.id, schedule, new Date());
    const link = timerPath(schedule);

    await signIn(guest);
    const presence = await reportTimerPresenceAction(schedule);

    expect(link).toBe(
      `/timer/${schedule.workMinutes}/${schedule.breakMinutes}/${schedule.startMs}`,
    );
    expect(link).not.toContain(quest.id);
    expect(presence).toStrictEqual({ kind: "count", others: 1 });
    expect(JSON.stringify(presence)).not.toContain(owner.email);
    await expect(getQuest(guest.id, quest.id)).resolves.toBeUndefined();
  });
});
