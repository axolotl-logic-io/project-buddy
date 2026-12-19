import { changeGrimoireStatus } from "@/server/writes/grimoires/store.ts";
// "use_case_recurring_tasks" and "use_case_daily_streaks" in
// use-cases/tasks.md, against the test database: a recurring task checked
// off before its period ends in its quest owner's time zone (midnight, or
// Sunday for a weekly one) reads unchecked after it, and the quest's
// history gives each task's check-off dates in that time zone.

import { and, eq, sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { changeSpellAction } from "@/actions/passages/spell-actions.ts";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { events } from "@/server/infrastructure/db/tables/events.ts";
import { spells } from "@/server/infrastructure/db/tables/passages.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import {
  readSpells,
  readSpellsNow,
} from "@/server/reads/passages/spell-reads.ts";
import {
  readRecurringTasks,
  readStreakGrimoires,
  readTaskHistory,
} from "@/server/reads/streaks/streak-reads.ts";
import { saveTimeZone } from "@/server/writes/accounts/users-store.ts";
import { readExperience } from "@/server/writes/experience/experience-store.ts";
import { writePassageContents } from "@/server/writes/passages/spell-store.ts";
import { markTaskPeriod } from "@/server/writes/streaks/streak-store.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import type { Grimoire } from "@/shared/contracts/grimoires/grimoire.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import type { PassageHistoryRequest } from "@/shared/domain/passages/spell.ts";
import {
  addDays,
  addPeriods,
  type Cadence,
  localDate,
  periodOf,
  STREAK_TABLE_PERIODS,
} from "@/shared/domain/streaks/streaks.ts";
import { addMember } from "../../support/grimoires/grimoire-members-test-kit.ts";
import { matching } from "../../support/matchers.mts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { checkOffAt } from "../../support/test-database/check-off-test-kit.ts";
import { testDatabaseTime } from "../../support/test-database/clock-test-kit.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";
import { signIn } from "../test-database/session-test-kit.ts";

interface Morning {
  readonly owner: User;
  readonly quest: Grimoire;
  readonly tasks: Awaited<ReturnType<typeof readPassages>>[number];
  readonly stretch: Spell;
  readonly water: Spell;
}

// The owner's quest with two tasks: Stretch, recurring with the cadence,
// daily unless given, and Water, a one-off.
async function morningTasks(cadence: Cadence = "daily"): Promise<Morning> {
  const owner = await testUser();
  const quest = await testData(owner).quest("Morning");
  const [tasks] = await readPassages(owner.id, quest.id);
  if (tasks === undefined) {
    throw new Error("The starting lists were not saved");
  }
  // Added one after the other, so Stretch takes the first task number.
  await writePassageContents(owner.id, quest.id, tasks.id, {
    kind: "add",
    text: "Stretch",
    cadence,
  });
  await writePassageContents(owner.id, quest.id, tasks.id, {
    kind: "add",
    text: "Water the plants",
  });
  const [stretch, water] = await readSpellsNow(owner.id, quest.id, tasks.id);
  if (stretch === undefined || water === undefined) {
    throw new Error("The tasks were not saved");
  }
  return { owner, quest, tasks, stretch, water };
}

// The owner's quest with two tasks checked off today: Stretch, recurring
// with the cadence, daily unless given, and Water, a one-off.
async function morning(cadence: Cadence = "daily"): Promise<Morning> {
  const found = await morningTasks(cadence);
  const { owner, quest, tasks, stretch, water } = found;
  await Promise.all(
    [stretch, water].map(({ id }) =>
      writePassageContents(owner.id, quest.id, tasks.id, {
        kind: "check",
        id,
        checkedOff: true,
      }),
    ),
  );
  return found;
}

// The quest's tasks, in the owner's time zone, as though added at the
// moment.
async function addedAt(quest: Grimoire, moment: Date): Promise<void> {
  await getDb()
    .update(spells)
    .set({ createdAt: moment })
    .where(eq(spells.questId, quest.id));
}

// Stretch's check-off dates and today in the owner's time zone, and
// whether it is done, read at the instant now.
async function streakAt(
  owner: User,
  quest: Grimoire,
  now: Date,
): Promise<{
  readonly today: string | undefined;
  readonly dates: readonly string[] | undefined;
  readonly done: boolean | undefined;
}> {
  const [history, [stretch]] = await Promise.all([
    readTaskHistory(owner.id, quest.id, now),
    readRecurringTasks(owner.id, quest.id, now),
  ]);
  return {
    today: history?.today,
    dates: history?.checkOffs.find(({ number }) => number === stretch?.number)
      ?.dates,
    done: stretch?.done,
  };
}

const DAY_MS = 86_400_000;
// When the tasks of the streaks below were added, well before any instant
// they are read at.
const ADDED = new Date("2025-12-01T00:00:00Z");
// The instant most streaks below are read at: noon UTC on Tuesday 10 March
// 2026.
const NOW = new Date("2026-03-10T12:00:00Z");
// Tokyo keeps UTC+9 all year, so the midnight that starts its 11 March is
// 15:00 UTC on the 10th.
const TOKYO = "Asia/Tokyo";
// Kiritimati is 14 hours ahead of UTC, so the midnight that starts its 11
// March is 10:00 UTC on the 10th.
const KIRITIMATI = "Pacific/Kiritimati";
const KIRITIMATI_MIDNIGHT = new Date("2026-03-10T10:00:00Z");
const TOKYO_MIDNIGHT = new Date("2026-03-10T15:00:00Z");
// New York moves its clocks from 02:00 EST to 03:00 EDT on Sunday 8 March
// 2026, so that day lasts 23 hours, and the midnight that ends it is 04:00
// UTC on the 9th, not 05:00 as the midnight that started it was.
const NEW_YORK = "America/New_York";
const NEW_YORK_MONDAY = new Date("2026-03-09T04:00:00Z");
// Days after a week's Sunday.
const THURSDAY = 4;
const SATURDAY = 6;

// Moves the quest's check-offs, and the dates they were saved on, a day
// back, as though midnight had passed since.
async function passMidnight(quest: Grimoire): Promise<void> {
  const db = getDb();
  await db
    .update(spells)
    .set({
      checkedOffOn: sql`${spells.checkedOffOn} - 1`,
    })
    .where(eq(spells.questId, quest.id));
  await db
    .update(events)
    .set({ gainedAt: sql`${events.gainedAt} - interval '1 day'` })
    .where(and(eq(events.questId, quest.id), eq(events.event, "checking-off")));
}

describe("use_case_recurring_tasks", () => {
  test("after midnight a recurring task reads unchecked and keeps its experience", async () => {
    const { owner, quest, tasks, stretch, water } = await morning();

    expect(
      (await readSpellsNow(owner.id, quest.id, tasks.id)).map(
        ({ text, checkedOff }) => ({ text, checkedOff }),
      ),
    ).toStrictEqual([
      { text: "Stretch", checkedOff: true },
      { text: "Water the plants", checkedOff: true },
    ]);

    const experience = await readExperience(owner.id);

    await passMidnight(quest);

    await expect(
      readSpellsNow(owner.id, quest.id, tasks.id),
    ).resolves.toMatchObject([
      { id: stretch.id, checkedOff: false, recurring: true },
      { id: water.id, checkedOff: true, recurring: false },
    ]);
    await expect(readExperience(owner.id)).resolves.toStrictEqual(experience);

    // Checking it off again counts for today.
    await writePassageContents(owner.id, quest.id, tasks.id, {
      kind: "check",
      id: stretch.id,
      checkedOff: true,
    });

    expect(
      (await readSpellsNow(owner.id, quest.id, tasks.id))[0],
    ).toMatchObject({ checkedOff: true });
  });

  test("midnight comes in the owner's time zone", async () => {
    const { owner, quest, tasks, stretch } = await morningTasks();

    await expect(saveTimeZone(owner.id, KIRITIMATI)).resolves.toBe(true);

    // 22:00 on the 10th in Kiritimati, and 08:00 on the 10th in UTC.
    await checkOffAt(
      owner,
      quest,
      { id: stretch.id, number: stretch.taskNumber ?? 0 },
      { at: new Date("2026-03-10T08:00:00Z"), timeZone: KIRITIMATI },
    );
    async function checkedOffAt(now: Date): Promise<boolean | undefined> {
      const [read] = await readSpells(owner.id, quest.id, tasks.id, now);
      return read?.checkedOff;
    }

    // Both instants fall on the 10th in UTC.
    await expect(
      checkedOffAt(new Date(KIRITIMATI_MIDNIGHT.getTime() - 1)),
    ).resolves.toBe(true);
    await expect(checkedOffAt(KIRITIMATI_MIDNIGHT)).resolves.toBe(false);
  });

  test.for(["weekly", "monthly"] as const)(
    "a %s task stays checked off until its period ends",
    async (cadence) => {
      const { owner, quest, tasks } = await morning(cadence);
      // The Sunday or the 1st this period started on.
      const start = periodOf(localDate(NOW, "UTC"), cadence);
      async function checkedOn(date: string): Promise<boolean | undefined> {
        await getDb()
          .update(spells)
          .set({ checkedOffOn: date })
          .where(eq(spells.questId, quest.id));
        const [stretch] = await readSpells(owner.id, quest.id, tasks.id, NOW);
        return stretch?.checkedOff;
      }

      await expect(checkedOn(start)).resolves.toBe(true);
      await expect(checkedOn(addDays(start, -1))).resolves.toBe(false);
    },
  );

  test("changing a task's cadence keeps it and its check-off", async () => {
    const { owner, quest, tasks, stretch } = await morning();
    await writePassageContents(owner.id, quest.id, tasks.id, {
      kind: "edit",
      id: stretch.id,
      text: stretch.text,
      cadence: "monthly",
    });

    expect(
      (await readSpellsNow(owner.id, quest.id, tasks.id))[0],
    ).toMatchObject({ checkedOff: true, recurring: true, cadence: "monthly" });

    await writePassageContents(owner.id, quest.id, tasks.id, {
      kind: "edit",
      id: stretch.id,
      text: stretch.text,
      cadence: null,
    });

    expect(
      (await readSpellsNow(owner.id, quest.id, tasks.id))[0],
    ).toMatchObject({ checkedOff: true, recurring: false });
  });

  test("a shared task edit saves text and cadence together with one undo", async () => {
    const { owner, quest, tasks, stretch } = await morning();
    const member = await testUser();
    await addMember(owner, quest.id, member);
    await signIn(member);
    const target = { questId: quest.id, listId: tasks.id };
    const edit = {
      kind: "edit",
      id: stretch.id,
      text: "Stretch shoulders",
      cadence: "weekly",
    } as const;
    const now = await testDatabaseTime();
    const history = await readTaskHistory(owner.id, quest.id, now);

    await expect(
      changeSpellAction({ ...target, change: { ...edit, text: " " } }),
    ).resolves.toMatchObject({ kind: "problem" });
    await expect(
      readSpellsNow(owner.id, quest.id, tasks.id),
    ).resolves.toMatchObject([{ text: "Stretch", cadence: "daily" }, {}]);

    let historyRequest: PassageHistoryRequest | undefined;

    await expect(
      writeExpiresRead(
        () => readStreakGrimoires(owner.id),
        async () => {
          const saved = await changeSpellAction({ ...target, change: edit });
          requireTestCondition(saved.kind === "saved", "Edit was refused");
          requireTestCondition(
            saved.historyRequest !== undefined,
            "Missing edit Undo",
          );
          ({ historyRequest } = saved);
        },
      ),
    ).resolves.toBe(true);

    requireTestCondition(historyRequest !== undefined, "Missing edit Undo");

    await expect(
      readRecurringTasks(owner.id, quest.id, now),
    ).resolves.toMatchObject([
      { text: edit.text, cadence: "weekly", done: true },
    ]);

    const undone = await changeSpellAction(historyRequest);
    requireTestCondition(
      undone.kind === "saved" && undone.historyRequest !== undefined,
      "Missing edit Redo",
    );

    await expect(
      readRecurringTasks(owner.id, quest.id, now),
    ).resolves.toMatchObject([
      { text: "Stretch", cadence: "daily", done: true },
    ]);

    await expect(
      changeSpellAction(undone.historyRequest),
    ).resolves.toMatchObject({ kind: "saved" });
    await expect(
      readRecurringTasks(owner.id, quest.id, now),
    ).resolves.toMatchObject([
      { text: edit.text, cadence: "weekly", done: true },
    ]);

    await expect(
      changeSpellAction({
        ...target,
        change: { ...edit, cadence: null },
      }),
    ).resolves.toMatchObject({ kind: "saved" });
    await expect(
      readRecurringTasks(owner.id, quest.id, now),
    ).resolves.toStrictEqual([]);
    await expect(
      readSpellsNow(owner.id, quest.id, tasks.id),
    ).resolves.toMatchObject([
      { id: stretch.id, text: edit.text, recurring: false, checkedOff: true },
      {},
    ]);
    await expect(
      readTaskHistory(owner.id, quest.id, now),
    ).resolves.toStrictEqual(history);
  });
});

describe("use_case_daily_streaks", () => {
  test("the history gives each task's check-off dates, and today, in the owner's time zone", async () => {
    const { owner, quest, stretch } = await morningTasks();
    await addedAt(quest, ADDED);
    const task = { id: stretch.id, number: stretch.taskNumber ?? 0 };
    await checkOffAt(owner, quest, task, {
      at: new Date(NOW.getTime() - DAY_MS),
      timeZone: "UTC",
    });
    await checkOffAt(owner, quest, task, { at: NOW, timeZone: "UTC" });

    await expect(
      readTaskHistory(owner.id, quest.id, NOW),
    ).resolves.toStrictEqual({
      today: "2026-03-10",
      timeZone: "UTC",
      checkOffs: matching.arrayContaining([
        { number: stretch.taskNumber, dates: ["2026-03-09", "2026-03-10"] },
      ]),
    });
    await expect(
      readRecurringTasks(owner.id, quest.id, NOW),
    ).resolves.toStrictEqual([
      {
        number: stretch.taskNumber,
        text: "Stretch",
        cadence: "daily",
        done: true,
        createdAt: ADDED,
      },
    ]);
  });

  test("a task done today reads not done from the owner's midnight, not UTC's", async () => {
    const { owner, quest, stretch } = await morningTasks();

    await expect(saveTimeZone(owner.id, TOKYO)).resolves.toBe(true);

    await addedAt(quest, ADDED);
    const task = { id: stretch.id, number: stretch.taskNumber ?? 0 };
    // Noon on the 10th in Tokyo.
    await checkOffAt(owner, quest, task, {
      at: new Date("2026-03-10T03:00:00Z"),
      timeZone: TOKYO,
    });

    // Both instants fall on the 10th in UTC.
    await expect(
      streakAt(owner, quest, new Date(TOKYO_MIDNIGHT.getTime() - 1)),
    ).resolves.toStrictEqual({
      today: "2026-03-10",
      dates: ["2026-03-10"],
      done: true,
    });
    await expect(streakAt(owner, quest, TOKYO_MIDNIGHT)).resolves.toStrictEqual(
      {
        today: "2026-03-11",
        dates: ["2026-03-10"],
        done: false,
      },
    );

    // Half past midnight on the 11th in Tokyo, still the 10th in UTC.
    const afterMidnight = new Date("2026-03-10T15:30:00Z");
    await checkOffAt(owner, quest, task, {
      at: afterMidnight,
      timeZone: TOKYO,
    });

    await expect(streakAt(owner, quest, afterMidnight)).resolves.toStrictEqual({
      today: "2026-03-11",
      dates: ["2026-03-10", "2026-03-11"],
      done: true,
    });
  });

  test("the day the clocks change ends at the owner's midnight", async () => {
    const { owner, quest, stretch } = await morningTasks();

    await expect(saveTimeZone(owner.id, NEW_YORK)).resolves.toBe(true);

    await addedAt(quest, ADDED);
    const task = { id: stretch.id, number: stretch.taskNumber ?? 0 };
    // Noon on Saturday 7 March, EST, and on Sunday 8 March, EDT.
    await checkOffAt(owner, quest, task, {
      at: new Date("2026-03-07T17:00:00Z"),
      timeZone: NEW_YORK,
    });
    await checkOffAt(owner, quest, task, {
      at: new Date("2026-03-08T16:00:00Z"),
      timeZone: NEW_YORK,
    });

    await expect(
      streakAt(owner, quest, new Date(NEW_YORK_MONDAY.getTime() - 1)),
    ).resolves.toStrictEqual({
      today: "2026-03-08",
      dates: ["2026-03-07", "2026-03-08"],
      done: true,
    });
    await expect(
      streakAt(owner, quest, NEW_YORK_MONDAY),
    ).resolves.toStrictEqual({
      today: "2026-03-09",
      dates: ["2026-03-07", "2026-03-08"],
      done: false,
    });

    // Half past midnight on Monday, EDT, which would be Sunday in EST.
    const monday = new Date("2026-03-09T04:30:00Z");
    await checkOffAt(owner, quest, task, { at: monday, timeZone: NEW_YORK });

    await expect(streakAt(owner, quest, monday)).resolves.toStrictEqual({
      today: "2026-03-09",
      dates: ["2026-03-07", "2026-03-08", "2026-03-09"],
      done: true,
    });
  });

  test("a weekly task resets at the owner's Sunday midnight", async () => {
    const { owner, quest, stretch } = await morningTasks("weekly");

    await expect(saveTimeZone(owner.id, NEW_YORK)).resolves.toBe(true);

    await addedAt(quest, ADDED);

    const task = { id: stretch.id, number: stretch.taskNumber ?? 0 };
    const sundayMidnight = new Date("2026-03-08T05:00:00Z");
    await checkOffAt(owner, quest, task, {
      at: new Date("2026-03-07T17:00:00Z"),
      timeZone: NEW_YORK,
    });

    await expect(
      streakAt(owner, quest, new Date(sundayMidnight.getTime() - 1)),
    ).resolves.toStrictEqual({
      today: "2026-03-07",
      dates: ["2026-03-07"],
      done: true,
    });
    await expect(streakAt(owner, quest, sundayMidnight)).resolves.toStrictEqual(
      {
        today: "2026-03-08",
        dates: ["2026-03-07"],
        done: false,
      },
    );

    await checkOffAt(owner, quest, task, {
      at: sundayMidnight,
      timeZone: NEW_YORK,
    });

    await expect(
      streakAt(owner, quest, NEW_YORK_MONDAY),
    ).resolves.toStrictEqual({
      today: "2026-03-09",
      dates: ["2026-03-07", "2026-03-08"],
      done: true,
    });
  });

  test("a member reads the owner's history, with the member's check-offs, and a stranger reads none", async () => {
    const { owner, quest, stretch } = await morningTasks();
    const [member, stranger] = [await testUser(), await testUser()];
    await addMember(owner, quest.id, member);
    await addedAt(quest, ADDED);
    const task = { id: stretch.id, number: stretch.taskNumber ?? 0 };
    await checkOffAt(owner, quest, task, {
      at: new Date(NOW.getTime() - DAY_MS),
      timeZone: "UTC",
    });
    await checkOffAt(member, quest, task, { at: NOW, timeZone: "UTC" });

    const history = await readTaskHistory(member.id, quest.id, NOW);

    expect(history?.checkOffs).toContainEqual({
      number: stretch.taskNumber,
      dates: ["2026-03-09", "2026-03-10"],
    });
    await expect(
      readTaskHistory(stranger.id, quest.id, NOW),
    ).resolves.toBeUndefined();
    await expect(
      readRecurringTasks(stranger.id, quest.id, NOW),
    ).resolves.toStrictEqual([]);
  });
});

describe("use_case_home_streaks", () => {
  test("reads each Active quest open to the user with a recurring task for Home", async () => {
    const { owner, quest, stretch } = await morning();
    const [member, stranger] = [await testUser(), await testUser()];
    await addMember(owner, quest.id, member);
    // A quest without a recurring task has no streaks to show.
    await testData(owner).quest("Errands");

    const now = await testDatabaseTime();
    const [read] = await readStreakGrimoires(member.id, now);

    await expect(readStreakGrimoires(owner.id, now)).resolves.toStrictEqual([
      read,
    ]);
    expect(read).toStrictEqual({
      quest: { id: quest.id, name: "Morning" },
      history: matching.objectContaining({ timeZone: "UTC" }),
      tasks: [matching.objectContaining({ number: stretch.taskNumber })],
    });
    await expect(readStreakGrimoires(stranger.id, now)).resolves.toStrictEqual(
      [],
    );
  });

  test("marking an earlier date adds or takes back that day's check-off", async () => {
    const { owner, quest, stretch } = await morningTasks();
    await addedAt(quest, ADDED);
    const number = stretch.taskNumber ?? 0;
    await checkOffAt(
      owner,
      quest,
      { id: stretch.id, number },
      { at: new Date(NOW.getTime() - DAY_MS), timeZone: "UTC" },
    );
    const today = localDate(NOW, "UTC");
    const yesterday = addDays(today, -1);
    const earlier = addDays(today, -2);
    const experience = await readExperience(owner.id);

    await expect(
      markTaskPeriod(
        owner.id,
        quest.id,
        { date: earlier, number, done: true },
        NOW,
      ),
    ).resolves.toBe(true);
    await expect(checkOffDates(owner, quest, number)).resolves.toStrictEqual([
      earlier,
      yesterday,
    ]);
    await expect(readExperience(owner.id)).resolves.not.toStrictEqual(
      experience,
    );

    await expect(
      markTaskPeriod(
        owner.id,
        quest.id,
        { date: yesterday, number, done: false },
        NOW,
      ),
    ).resolves.toBe(true);
    await expect(checkOffDates(owner, quest, number)).resolves.toStrictEqual([
      earlier,
    ]);
  });

  test("a square shown as today remains on its selected date across the owner's midnight", async () => {
    const { owner, quest, stretch } = await morningTasks();
    await saveTimeZone(owner.id, TOKYO);
    const before = new Date(TOKYO_MIDNIGHT.getTime() - 1);
    const rendered = await readTaskHistory(owner.id, quest.id, before);
    requireTestCondition(
      rendered !== undefined && stretch.taskNumber !== null,
      "Missing streak task",
    );

    await expect(
      markTaskPeriod(
        owner.id,
        quest.id,
        {
          date: rendered.today,
          number: stretch.taskNumber,
          done: true,
        },
        TOKYO_MIDNIGHT,
      ),
    ).resolves.toBe(true);
    await expect(streakAt(owner, quest, TOKYO_MIDNIGHT)).resolves.toMatchObject(
      {
        today: addDays(rendered.today, 1),
        dates: [rendered.today],
        done: false,
      },
    );
  });

  test("marking the current square checks off the task through the ordinary write", async () => {
    const { owner, quest, stretch, tasks } = await morningTasks();
    const now = await testDatabaseTime();
    const today = localDate(now, "UTC");
    requireTestCondition(stretch.taskNumber !== null, "Missing task number");

    await expect(
      markTaskPeriod(owner.id, quest.id, {
        date: today,
        number: stretch.taskNumber,
        done: true,
      }),
    ).resolves.toBe(true);
    await expect(
      readSpellsNow(owner.id, quest.id, tasks.id),
    ).resolves.toContainEqual(
      matching.objectContaining({ id: stretch.id, checkedOff: true }),
    );
    await expect(
      checkOffDates(owner, quest, stretch.taskNumber, now),
    ).resolves.toStrictEqual([today]);

    const [list] = await readPassages(owner.id, quest.id);
    requireTestCondition(list?.id === tasks.id, "Missing task scroll");

    await expect(
      writePassageContents(owner.id, quest.id, list.id, {
        kind: "undo",
        version: list.version,
      }),
    ).resolves.toMatchObject({ result: "saved" });
    await expect(
      checkOffDates(owner, quest, stretch.taskNumber, now),
    ).resolves.toBeUndefined();
  });

  test("a date before the task was added can be marked", async () => {
    const { owner, quest, stretch } = await morningTasks();
    // Added today.
    await addedAt(quest, NOW);
    const number = stretch.taskNumber ?? 0;
    const today = localDate(NOW, "UTC");
    const earlier = addDays(today, -2);

    await expect(
      markTaskPeriod(
        owner.id,
        quest.id,
        { date: earlier, number, done: true },
        NOW,
      ),
    ).resolves.toBe(true);
    await expect(checkOffDates(owner, quest, number)).resolves.toStrictEqual([
      earlier,
    ]);
  });

  test("a mark is refused for a future date, a date out of the table, a one-off task, a deleted quest or a stranger", async () => {
    const { owner, quest, stretch, water } = await morningTasks();
    const stranger = await testUser();
    await addedAt(quest, ADDED);
    const number = stretch.taskNumber ?? 0;
    await checkOffAt(
      owner,
      quest,
      { id: stretch.id, number },
      { at: NOW, timeZone: "UTC" },
    );
    const today = localDate(NOW, "UTC");
    const yesterday = addDays(today, -1);
    const mark = { date: yesterday, number, done: true };

    await expect(
      Promise.all([
        markTaskPeriod(
          owner.id,
          quest.id,
          { ...mark, date: addDays(today, 1) },
          NOW,
        ),
        markTaskPeriod(
          owner.id,
          quest.id,
          { ...mark, date: addDays(today, -STREAK_TABLE_PERIODS) },
          NOW,
        ),
        markTaskPeriod(
          owner.id,
          quest.id,
          { ...mark, number: water.taskNumber ?? 0 },
          NOW,
        ),
        markTaskPeriod(stranger.id, quest.id, mark, NOW),
      ]),
    ).resolves.toStrictEqual([false, false, false, false]);

    await changeGrimoireStatus(owner.id, quest.id, "deleted");

    await expect(markTaskPeriod(owner.id, quest.id, mark, NOW)).resolves.toBe(
      false,
    );
    await expect(checkOffDates(owner, quest, number)).resolves.toStrictEqual([
      today,
    ]);
  });
});

describe("use_case_home_streaks with weeks", () => {
  test("marking an earlier week adds a check-off in it, and unchecking takes back the week's", async () => {
    const { owner, quest, stretch } = await morningTasks("weekly");
    await addedAt(quest, ADDED);
    // Thursday 12 March 2026.
    const now = new Date(NOW.getTime() + 2 * DAY_MS);
    const number = stretch.taskNumber ?? 0;
    await checkOffAt(
      owner,
      quest,
      { id: stretch.id, number },
      { at: now, timeZone: "UTC" },
    );
    const today = localDate(now, "UTC");
    const lastWeek = addPeriods(today, "weekly", -1);

    // Any date in the week marks it, at its Sunday.
    await expect(
      markTaskPeriod(
        owner.id,
        quest.id,
        { date: addDays(lastWeek, THURSDAY), number, done: true },
        now,
      ),
    ).resolves.toBe(true);
    await expect(
      checkOffDates(owner, quest, number, now),
    ).resolves.toStrictEqual([lastWeek, today]);

    await expect(
      Promise.all([
        markTaskPeriod(
          owner.id,
          quest.id,
          { date: addPeriods(today, "weekly", 1), number, done: false },
          now,
        ),
        markTaskPeriod(
          owner.id,
          quest.id,
          {
            date: addPeriods(today, "weekly", -STREAK_TABLE_PERIODS),
            number,
            done: true,
          },
          now,
        ),
      ]),
    ).resolves.toStrictEqual([false, false]);

    await expect(
      markTaskPeriod(
        owner.id,
        quest.id,
        { date: addDays(lastWeek, SATURDAY), number, done: false },
        now,
      ),
    ).resolves.toBe(true);
    await expect(
      checkOffDates(owner, quest, number, now),
    ).resolves.toStrictEqual([today]);
  });
});

// The dates of a task's check-offs in the quest's history, read at the
// instant now, NOW unless given.
async function checkOffDates(
  owner: User,
  quest: Grimoire,
  number: number,
  now: Date = NOW,
): Promise<readonly string[] | undefined> {
  const history = await readTaskHistory(owner.id, quest.id, now);
  return history?.checkOffs.find((each) => each.number === number)?.dates;
}
