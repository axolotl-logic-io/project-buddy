// "use_case_health" in use-cases/health.md, against the test database: each
// period a recurring task missed since the user's health began does damage
// at its midnight, checking a task off heals them, a check-off for an
// earlier period counts as made in it, taking back that period's damage
// for everyone in the quest and healing and earning at the end of the
// period, unchecking takes the healing and experience back, a member takes
// no damage from periods before they joined and heals from their own
// check-offs, and a completed quest does no damage. A check-off expires the
// health of everyone in its quest.

import { eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import type { User } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { listItems } from "@/db/tables/lists.ts";
import { questMembers } from "@/db/tables/quest-members.ts";
import { users } from "@/db/tables/users.ts";
import { EVENT_KIND_WEIGHTS } from "@/experience/experience.ts";
import { readExperience } from "@/experience/experience-store.ts";
import {
  type Activity,
  type ActivityEntry,
  HEALING,
  MAX_HEALTH,
  MISS_DAMAGE,
  todayTotals,
} from "@/health/health.ts";
import { readActivity, readActivityNow } from "@/health/health-store.ts";
import type { ListId } from "@/lists/list.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import { writeListContents } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import { changeQuestStatus } from "@/quests/quest-status-store.ts";
import type { Quest } from "@/quests/store.ts";
import { markTaskPeriod } from "@/streaks/streak-store.ts";
import { addDays, localDate, startOfDate } from "@/streaks/streaks.ts";
import { addMember } from "../../support/quests/quest-members-test-kit.ts";
import { testDatabaseTime } from "../../support/test-database/clock-test-kit.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { checkOffAt } from "../streaks/check-off-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

const TASK_AGE_DAYS = 20;

interface Morning {
  readonly owner: User;
  readonly quest: Quest;
  readonly tasksList: ListId;
  readonly stretch: ListItem;
  readonly floss: ListItem;
}

// The user's health began at the start of the day before yesterday.
async function healthFromTwoDaysAgo(user: User): Promise<void> {
  const twoDaysAgo = await testDatabaseTime(-2);
  await getDb()
    .update(users)
    .set({
      healthSince: startOfDate(localDate(twoDaysAgo, "UTC"), "UTC"),
    })
    .where(eq(users.id, user.id));
}

// The owner's quest with two daily tasks, Stretch and Floss, added weeks
// ago and never checked off, and their health begun two days ago: so two
// midnights have passed with both missed.
async function morning(): Promise<Morning> {
  const owner = await testUser();
  const data = testData(owner);
  const quest = await data.quest("Morning");
  const stretch = await data.task(quest, "Stretch");
  const floss = await data.task(quest, "Floss");
  const [tasks] = await readLists(owner.id, quest.id);
  if (tasks === undefined) {
    throw new Error("The starting lists were not saved");
  }
  await Promise.all(
    [stretch, floss].map(({ id }) =>
      writeListContents(owner.id, quest.id, tasks.id, {
        kind: "recurring",
        id,
        cadence: "daily",
      }),
    ),
  );
  await getDb()
    .update(listItems)
    .set({ createdAt: await testDatabaseTime(-TASK_AGE_DAYS) })
    .where(eq(listItems.questId, quest.id));
  await healthFromTwoDaysAgo(owner);
  return { owner, quest, tasksList: tasks.id, stretch, floss };
}

// When the fixed-instant tests below read: noon UTC on Tuesday 10 March
// 2026, with the owner's health begun at the start of the 8th and their
// tasks added weeks before, so two midnights have passed with both missed.
const NOW = new Date("2026-03-10T12:00:00Z");
const HEALTH_SINCE = new Date("2026-03-08T00:00:00Z");
const ADDED = new Date("2026-02-18T00:00:00Z");

// Moves the owner's health and tasks to the fixed instants above.
async function atFixedInstants({ owner, quest }: Morning): Promise<void> {
  const db = getDb();
  await db
    .update(users)
    .set({ healthSince: HEALTH_SINCE })
    .where(eq(users.id, owner.id));
  await db
    .update(listItems)
    .set({ createdAt: ADDED })
    .where(eq(listItems.questId, quest.id));
}

function check(
  { owner, quest, tasksList }: Morning,
  task: ListItem,
  checkedOff: boolean,
  by: User = owner,
): Promise<unknown> {
  return writeListContents(by.id, quest.id, tasksList, {
    kind: "check",
    id: task.id,
    checkedOff,
  });
}

// Checks Floss off, or unchecks it, for the day of localDate from Home's
// Streaks, at the fixed instant NOW.
async function markFloss(
  { owner, quest, floss }: Morning,
  day: string,
  done: boolean,
  by: User = owner,
): Promise<void> {
  const marked = await markTaskPeriod(
    by.id,
    quest.id,
    { localDate: day, number: floss.taskNumber ?? 0, done },
    NOW,
  );
  if (!marked) {
    throw new Error(`Floss was not marked for ${day}`);
  }
}

function entries(activity: Activity, quest: Quest): readonly ActivityEntry[] {
  return activity.days
    .flatMap((day) => day.entries)
    .filter((entry) => entry.quest?.id === quest.id);
}

function missed(activity: Activity, quest: Quest): readonly ActivityEntry[] {
  return entries(activity, quest).filter((entry) => entry.kind === "missing");
}

function healing(activity: Activity, quest: Quest): readonly ActivityEntry[] {
  return entries(activity, quest).filter((entry) => entry.health > 0);
}

describe("use_case_health", () => {
  test("each midnight a recurring task passed unchecked does damage on the day it ended", async () => {
    const morningQuest = await morning();
    const { owner, quest } = morningQuest;
    await atFixedInstants(morningQuest);
    const activity = await readActivity(owner.id, NOW);
    const today = "2026-03-10";

    expect(activity.today).toBe(today);
    // Newest day first: last midnight closed yesterday.
    expect(missed(activity, quest)).toEqual([
      expect.objectContaining({
        at: new Date(`${today}T00:00:00Z`),
        health: -2 * MISS_DAMAGE,
        tasks: ["Stretch", "Floss"],
        cadence: "daily",
      }),
      expect.objectContaining({
        at: new Date(`${addDays(today, -1)}T00:00:00Z`),
        health: -2 * MISS_DAMAGE,
        tasks: ["Stretch", "Floss"],
      }),
    ]);
    expect(activity.health).toBe(MAX_HEALTH - 2 * 2 * MISS_DAMAGE);
    expect(activity.days.map((day) => day.date)).toEqual([
      today,
      addDays(today, -1),
      addDays(today, -2),
    ]);
    expect(activity.atStake).toEqual([
      expect.objectContaining({
        tasks: ["Stretch", "Floss"],
        health: -2 * MISS_DAMAGE,
      }),
    ]);
  });

  test("checking a task off heals the same on time as for an earlier day", async () => {
    const morningQuest = await morning();
    const { owner, quest, stretch } = morningQuest;
    await atFixedInstants(morningQuest);
    const today = "2026-03-10";

    // 08:00 on the 10th, on time.
    await checkOffAt(
      owner,
      quest,
      { id: stretch.id, number: stretch.taskNumber ?? 0 },
      { at: new Date("2026-03-10T08:00:00Z"), timeZone: "UTC" },
    );
    await markFloss(morningQuest, addDays(today, -1), true);
    const activity = await readActivity(owner.id, NOW);
    expect(healing(activity, quest)).toEqual([
      expect.objectContaining({
        task: "Stretch",
        health: HEALING,
        madeOn: undefined,
      }),
      expect.objectContaining({
        task: "Floss",
        health: HEALING,
        madeOn: today,
      }),
    ]);
    expect(activity.atStake).toEqual([
      expect.objectContaining({ tasks: ["Floss"] }),
    ]);
  });

  // Issue #1296's first scenario.
  test("a check-off for yesterday counts as made yesterday: it undoes the damage, heals at its end and earns", async () => {
    const morningQuest = await morning();
    const { owner } = morningQuest;
    await atFixedInstants(morningQuest);
    const today = "2026-03-10";
    const before = await readActivity(owner.id, NOW);
    const { experience } = await readExperience(owner.id);

    await markFloss(morningQuest, addDays(today, -1), true);
    const activity = await readActivity(owner.id, NOW);
    expect(activity.health).toBe(before.health + MISS_DAMAGE + HEALING);
    expect((await readExperience(owner.id)).experience).toBe(
      experience + EVENT_KIND_WEIGHTS["checking-off"],
    );
    const [, yesterday] = activity.days;
    expect(yesterday?.date).toBe(addDays(today, -1));
    expect(yesterday?.entries).toEqual([
      expect.objectContaining({
        kind: "checking-off",
        task: "Floss",
        at: new Date(`${addDays(today, -1)}T23:59:59.999Z`),
        madeOn: today,
      }),
      expect.objectContaining({
        kind: "missing",
        at: new Date(`${today}T00:00:00Z`),
        tasks: ["Stretch"],
      }),
    ]);
    expect(todayTotals(activity).damage.tasks).toEqual(["Stretch"]);
  });

  // Issue #1296's second scenario.
  test("a check-off for an earlier day takes back that day's damage, until it is unchecked", async () => {
    const morningQuest = await morning();
    const { owner, quest } = morningQuest;
    await atFixedInstants(morningQuest);
    const today = "2026-03-10";
    const damaged = MAX_HEALTH - 2 * 2 * MISS_DAMAGE;
    const { experience } = await readExperience(owner.id);

    // Yesterday, and the day before it, two days late.
    await markFloss(morningQuest, addDays(today, -1), true);
    await markFloss(morningQuest, addDays(today, -2), true);
    let activity = await readActivity(owner.id, NOW);
    expect(missed(activity, quest)).toEqual([
      expect.objectContaining({
        at: new Date(`${today}T00:00:00Z`),
        health: -MISS_DAMAGE,
        tasks: ["Stretch"],
      }),
      expect.objectContaining({
        at: new Date(`${addDays(today, -1)}T00:00:00Z`),
        health: -MISS_DAMAGE,
        tasks: ["Stretch"],
      }),
    ]);
    // The 8th's check-off counts at the end of the 8th, at full health, so
    // its healing is lost.
    expect(activity.health).toBe(damaged + 2 * MISS_DAMAGE + HEALING);

    await markFloss(morningQuest, addDays(today, -2), false);
    activity = await readActivity(owner.id, NOW);
    expect(missed(activity, quest)[1]).toEqual(
      expect.objectContaining({ tasks: ["Stretch", "Floss"] }),
    );
    expect(activity.health).toBe(damaged + MISS_DAMAGE + HEALING);

    await markFloss(morningQuest, addDays(today, -1), false);
    activity = await readActivity(owner.id, NOW);
    expect(missed(activity, quest)[0]).toEqual(
      expect.objectContaining({
        at: new Date(`${today}T00:00:00Z`),
        tasks: ["Stretch", "Floss"],
      }),
    );
    expect(healing(activity, quest)).toEqual([]);
    expect(activity.health).toBe(damaged);
    expect((await readExperience(owner.id)).experience).toBe(experience);
  });

  // Issue #1296's third scenario.
  test("a member's check-off for an earlier day takes back that day's damage for everyone", async () => {
    const morningQuest = await morning();
    const { owner, quest } = morningQuest;
    await atFixedInstants(morningQuest);
    const member = await testUser();
    await addMember(owner, quest.id, member);
    // The member's health, like the owner's, began on the 8th, when they
    // had already joined, so both missed tasks damaged them too.
    await getDb()
      .update(users)
      .set({ healthSince: HEALTH_SINCE })
      .where(eq(users.id, member.id));
    await getDb()
      .update(questMembers)
      .set({ joinedAt: HEALTH_SINCE })
      .where(eq(questMembers.userId, member.id));
    const [ownerBefore, memberBefore] = await Promise.all([
      readActivity(owner.id, NOW),
      readActivity(member.id, NOW),
    ]);
    expect(memberBefore.health).toBe(ownerBefore.health);

    await markFloss(morningQuest, "2026-03-09", true, member);
    const [activity, theirs] = await Promise.all([
      readActivity(owner.id, NOW),
      readActivity(member.id, NOW),
    ]);
    expect(missed(activity, quest)[0]).toEqual(
      expect.objectContaining({ tasks: ["Stretch"] }),
    );
    // Both missed the 8th; only Stretch missed the 9th.
    expect(activity.health).toBe(MAX_HEALTH - 2 * MISS_DAMAGE - MISS_DAMAGE);
    expect(activity.health).toBe(ownerBefore.health + MISS_DAMAGE);
    expect(healing(activity, quest)).toEqual([]);
    expect(theirs.health).toBe(memberBefore.health + MISS_DAMAGE + HEALING);
  });

  // Checking off and unchecking are writes, which stamp the database's
  // clock, so this reads by that clock too, and asserts nothing that
  // depends on the date.
  test("unchecking a task takes its healing back", async () => {
    const morningQuest = await morning();
    const { owner, quest, stretch } = morningQuest;

    await check(morningQuest, stretch, true);
    expect(healing(await readActivityNow(owner.id), quest)).toEqual([
      expect.objectContaining({ task: "Stretch", health: HEALING }),
    ]);

    await check(morningQuest, stretch, false);
    expect(healing(await readActivityNow(owner.id), quest)).toEqual([]);
  });

  test("a member takes no damage from before they joined, and their check-offs heal them, not the owner", async () => {
    const morningQuest = await morning();
    const { owner, quest, stretch } = morningQuest;
    const member = await testUser();
    await healthFromTwoDaysAgo(member);
    await addMember(owner, quest.id, member);

    await check(morningQuest, stretch, true, member);
    const [mine, theirs] = await Promise.all([
      readActivityNow(member.id),
      readActivityNow(owner.id),
    ]);
    expect(missed(mine, quest)).toEqual([]);
    expect(healing(mine, quest)).toEqual([
      expect.objectContaining({ task: "Stretch", health: HEALING }),
    ]);
    expect(healing(theirs, quest)).toEqual([]);
    // The member's check-off saves the task tonight for everyone in it.
    expect(theirs.atStake).toEqual([
      expect.objectContaining({ tasks: ["Floss"] }),
    ]);
  });

  test("a check-off by anyone in the quest expires the health of everyone in it", async () => {
    const morningQuest = await morning();
    const { owner, quest, stretch } = morningQuest;
    const member = await testUser();
    await addMember(owner, quest.id, member);
    expect(
      await writeExpiresRead(
        () => readActivityNow(owner.id),
        () => check(morningQuest, stretch, true, member),
      ),
    ).toBe(true);
    expect(
      await writeExpiresRead(
        () => readActivityNow(member.id),
        () => check(morningQuest, stretch, false),
      ),
    ).toBe(true);
  });

  test("a completed quest does no damage", async () => {
    const { owner, quest } = await morning();
    await changeQuestStatus(owner.id, {
      questId: quest.id,
      fromStatus: "active",
      toStatus: "completed",
      revision: quest.statusRevision,
    });
    const activity = await readActivityNow(owner.id);
    expect(missed(activity, quest)).toEqual([]);
    expect(activity.atStake).toEqual([]);
    expect(activity.health).toBe(MAX_HEALTH);
  });
});
