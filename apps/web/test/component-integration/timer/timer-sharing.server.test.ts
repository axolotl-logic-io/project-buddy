// A shared timer link grants no access to the owner’s quest.
import { describe, expect, test } from "vitest";
import { getQuest } from "@/quests/store.ts";
import { type TimerSchedule, timerPath } from "@/timer/schedule.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";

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
    await expect(getQuest(guest.id, quest.id)).resolves.toBeUndefined();
  });
});
