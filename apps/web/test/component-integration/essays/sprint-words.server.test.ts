import { describe, expect, test } from "vitest";
import { saveTimeZone } from "@/accounts/users-store.ts";
import { saveParagraph } from "@/essays/essay-store.ts";
import { readSprintWords } from "@/essays/sprint-word-store.ts";
import { readExperience } from "@/experience/experience-store.ts";
import { saveList } from "@/lists/list-store.ts";
import type { TimerSchedule } from "@/timer/schedule.ts";
import { changeFollowedTimer } from "@/timer/sprints.ts";
import { addMember } from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

const MIDNIGHT = Date.parse("2026-11-15T08:00:00Z");
const MINUTE = 60_000;
const GLOBAL = { startMs: 0, workMinutes: 4, breakMinutes: 1 };
const BEFORE_MIDNIGHT: TimerSchedule = {
  startMs: MIDNIGHT - MINUTE,
  workMinutes: 5,
  breakMinutes: 2,
};
const AFTER_RESTART: TimerSchedule = {
  startMs: MIDNIGHT + 2 * MINUTE,
  workMinutes: 2,
  breakMinutes: 1,
};

const WORK_END = 4;

function at(minutes: number): Date {
  return new Date(MIDNIGHT + minutes * MINUTE);
}

describe("sprint words", () => {
  test("use_case_sprint_words", async () => {
    const [owner, writer, outsider] = await Promise.all([
      testUser(),
      testUser(),
      testUser(),
    ]);
    await saveTimeZone(owner.id, "America/Los_Angeles");
    await saveTimeZone(writer.id, "UTC");
    const quest = await testData(owner).quest("Rivers");
    const other = await testData(writer).quest("Mountains");
    await addMember(owner, quest.id, writer);
    const essay = await saveList(owner.id, quest.id, {
      type: "essay",
      name: "Rivers Remembered",
    });
    const second = await saveList(writer.id, other.id, {
      type: "essay",
      name: "A Mountain",
    });
    requireTestCondition(
      essay !== undefined &&
        essay !== "invalid-text" &&
        second !== undefined &&
        second !== "invalid-text",
      "Essays were not created",
    );
    const address = { essayId: essay.id, questId: quest.id };
    const first = await saveParagraph(
      writer.id,
      address,
      { text: "one two three four five six" },
      at(-1),
    );
    requireTestCondition(
      first.kind === "saved" && first.current !== undefined,
      "First paragraph was not saved",
    );
    const { id, version } = first.current;
    const before = changeFollowedTimer(
      [],
      BEFORE_MIDNIGHT,
      BEFORE_MIDNIGHT.startMs,
    );
    const paused = changeFollowedTimer(before, undefined, MIDNIGHT - 1);
    const resumed = changeFollowedTimer(paused, BEFORE_MIDNIGHT, MIDNIGHT);
    const questTimers = changeFollowedTimer(
      resumed,
      AFTER_RESTART,
      AFTER_RESTART.startMs,
    );
    const global = changeFollowedTimer([], GLOBAL, MIDNIGHT);
    function readQuest(): ReturnType<typeof readSprintWords> {
      return readSprintWords(writer.id, quest.id, questTimers, at(WORK_END));
    }

    await expect(
      readSprintWords(outsider.id, quest.id, questTimers, at(WORK_END)),
    ).resolves.toBeUndefined();
    await expect(
      readSprintWords(outsider.id, undefined, global, at(WORK_END)),
    ).resolves.toBeUndefined();
    expect((await readQuest())?.sprints).toMatchObject([
      { startMs: BEFORE_MIDNIGHT.startMs, words: 6, writtenToday: false },
    ]);

    await expect(
      writeExpiresRead(readQuest, () =>
        saveParagraph(
          writer.id,
          address,
          { id, version, text: "one two" },
          at(1),
        ),
      ),
    ).resolves.toBe(true);

    await saveParagraph(
      owner.id,
      address,
      { text: "another person's words" },
      at(1),
    );
    await saveParagraph(
      writer.id,
      { essayId: second.id, questId: other.id },
      { text: "Elsewhere" },
      at(2),
    );
    await saveParagraph(writer.id, address, { text: "new work" }, at(2));
    await saveParagraph(
      writer.id,
      address,
      { text: "words during the quest break" },
      at(WORK_END),
    );

    await expect(readQuest()).resolves.toMatchObject({
      timeZone: "America/Los_Angeles",
      sprints: [
        { startMs: BEFORE_MIDNIGHT.startMs, words: 2, writtenToday: true },
        { startMs: AFTER_RESTART.startMs, words: 2, writtenToday: true },
      ],
    });
    await expect(
      readSprintWords(writer.id, undefined, global, at(WORK_END)),
    ).resolves.toMatchObject({
      timeZone: "UTC",
      sprints: [{ startMs: MIDNIGHT, words: -1, writtenToday: true }],
    });
    expect((await readExperience(writer.id)).counts.writing).toBe(0);
  });
});
