import { saveList } from "@/lists/list-store.ts";
// Health and Badlands fight replay through the real stores.

import { and, eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { saveUserName, type User } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { fighters, fightRecords } from "@/db/tables/fights.ts";
import { listItems } from "@/db/tables/lists.ts";
import { questMembers } from "@/db/tables/quest-members.ts";
import { users } from "@/db/tables/users.ts";
import { saveParagraph } from "@/essays/essay-store.ts";
import { EVENT_KIND_WEIGHTS } from "@/experience/experience.ts";
import { readExperience } from "@/experience/experience-store.ts";
import { type BadlandsView, readBadlands } from "@/fights/badlands.ts";
import type { Bestiary } from "@/fights/bestiary.ts";
import { fightView } from "@/fights/fight-view.ts";
import {
  type Activity,
  type ActivityEntry,
  HEALING,
  MAX_HEALTH,
} from "@/health/health.ts";
import {
  changeFight,
  readActivity,
  readActivityNow,
} from "@/health/health-store.ts";
import type { ListId } from "@/lists/list.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import { writeListContents } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import { removeFromQuest } from "@/quests/membership-store.ts";
import { changeQuestStatus } from "@/quests/quest-status-store.ts";
import type { Quest } from "@/quests/store.ts";
import { markTaskPeriod } from "@/streaks/streak-store.ts";
import {
  addDays,
  type Cadence,
  localDate,
  startOfDate,
} from "@/streaks/streaks.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import {
  BURNOUT_WISP,
  fixtureMonster,
  SKELETON,
  SNOOZE_IMP,
} from "../../support/fights-test-kit.ts";
import { addMember } from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { checkOffAt } from "../../support/test-database/check-off-test-kit.ts";
import { testDatabaseTime } from "../../support/test-database/clock-test-kit.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { seedFight } from "../../support/test-database/fight-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

const DAILY: Cadence = "daily";
const TASK_AGE_DAYS = 20;
const PAST_FIGHT_DAYS = 5;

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
async function atFixedInstants(
  { owner, quest }: Morning,
  home = true,
): Promise<void> {
  const db = getDb();
  await db
    .update(users)
    .set({ healthSince: HEALTH_SINCE })
    .where(eq(users.id, owner.id));
  await db
    .update(listItems)
    .set({ createdAt: ADDED, recurringSince: ADDED })
    .where(eq(listItems.questId, quest.id));
  if (home) {
    await seedFight(owner, SNOOZE_IMP.id, HEALTH_SINCE);
  }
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
    const { owner, quest, tasksList } = morningQuest;
    await atFixedInstants(morningQuest);
    const activity = await readActivity(owner.id, NOW);
    const today = "2026-03-10";

    expect(activity.today).toBe(today);
    // Newest day first: last midnight closed yesterday.
    expect(missed(activity, quest)).toStrictEqual([
      expect.objectContaining({
        at: new Date(`${today}T00:00:00Z`),
        health: -2 * SNOOZE_IMP.missedRecurring,
        tasks: ["Stretch", "Floss"],
        cadence: "daily",
      }),
      expect.objectContaining({
        at: new Date(`${addDays(today, -1)}T00:00:00Z`),
        health: -2 * SNOOZE_IMP.missedRecurring,
        tasks: ["Stretch", "Floss"],
      }),
    ]);
    expect(activity.health).toBe(
      MAX_HEALTH - 2 * 2 * SNOOZE_IMP.missedRecurring,
    );
    expect(activity.days.map((day) => day.date)).toStrictEqual([
      today,
      addDays(today, -1),
      addDays(today, -2),
    ]);
    expect(activity.atStake).toStrictEqual([
      expect.objectContaining({
        tasks: [
          { text: "Stretch", list: tasksList },
          { text: "Floss", list: tasksList },
        ],
        health: -2 * SNOOZE_IMP.missedRecurring,
      }),
    ]);
  });

  test("on-time and late recurring check-offs hit during a fight", async () => {
    const morningQuest = await morning();
    const { owner, quest, stretch } = morningQuest;
    await atFixedInstants(morningQuest);
    await checkOffAt(
      owner,
      quest,
      { id: stretch.id, number: stretch.taskNumber ?? 0 },
      {
        at: new Date("2026-03-10T08:00:00Z"),
        timeZone: "UTC",
        cadence: "daily",
      },
    );
    await markFloss(morningQuest, "2026-03-09", true);
    const activity = await readActivity(owner.id, NOW);

    expect(healing(activity, quest)).toStrictEqual([
      expect.objectContaining({ task: "Stretch", health: HEALING }),
      expect.objectContaining({ task: "Floss", health: HEALING }),
    ]);
    expect(activity.fight?.hitPointsLeft).toBe(SNOOZE_IMP.hitPoints - 2);
    expect(activity.atStake).toStrictEqual([
      expect.objectContaining({
        tasks: [expect.objectContaining({ text: "Floss" })],
      }),
    ]);
  });

  // Issue #1296's first scenario.
  test("a check-off for yesterday counts as made yesterday: it undoes the damage, hits at its end and earns", async () => {
    const morningQuest = await morning();
    const { owner } = morningQuest;
    await atFixedInstants(morningQuest);
    const today = "2026-03-10";
    const before = await readActivity(owner.id, NOW);
    const { experience } = await readExperience(owner.id);

    await markFloss(morningQuest, addDays(today, -1), true);
    const activity = await readActivity(owner.id, NOW);

    expect(activity.health).toBe(
      before.health + SNOOZE_IMP.missedRecurring + HEALING,
    );
    expect((await readExperience(owner.id)).experience).toBe(
      experience + EVENT_KIND_WEIGHTS["checking-off"],
    );

    const [, yesterday] = activity.days;

    expect(yesterday?.date).toBe(addDays(today, -1));
    expect(yesterday?.entries).toStrictEqual([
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
  });

  // Issue #1296's second scenario.
  test("a check-off for an earlier day takes back that day's damage, until it is unchecked", async () => {
    const morningQuest = await morning();
    const { owner, quest } = morningQuest;
    await atFixedInstants(morningQuest);
    const today = "2026-03-10";
    const damaged = MAX_HEALTH - 2 * 2 * SNOOZE_IMP.missedRecurring;
    const { experience } = await readExperience(owner.id);

    // Yesterday, and the day before it, two days late.
    await markFloss(morningQuest, addDays(today, -1), true);
    await markFloss(morningQuest, addDays(today, -2), true);
    let activity = await readActivity(owner.id, NOW);

    expect(missed(activity, quest)).toStrictEqual([
      expect.objectContaining({
        at: new Date(`${today}T00:00:00Z`),
        health: -SNOOZE_IMP.missedRecurring,
        tasks: ["Stretch"],
      }),
      expect.objectContaining({
        at: new Date(`${addDays(today, -1)}T00:00:00Z`),
        health: -SNOOZE_IMP.missedRecurring,
        tasks: ["Stretch"],
      }),
    ]);
    expect(activity.health).toBe(
      damaged + 2 * (SNOOZE_IMP.missedRecurring + HEALING),
    );

    await markFloss(morningQuest, addDays(today, -2), false);
    activity = await readActivity(owner.id, NOW);

    expect(missed(activity, quest)[1]).toStrictEqual(
      expect.objectContaining({ tasks: ["Stretch", "Floss"] }),
    );
    expect(activity.health).toBe(
      damaged + SNOOZE_IMP.missedRecurring + HEALING,
    );

    await markFloss(morningQuest, addDays(today, -1), false);
    activity = await readActivity(owner.id, NOW);

    expect(missed(activity, quest)[0]).toStrictEqual(
      expect.objectContaining({
        at: new Date(`${today}T00:00:00Z`),
        tasks: ["Stretch", "Floss"],
      }),
    );
    expect(healing(activity, quest)).toStrictEqual([]);
    expect(activity.health).toBe(damaged);
    expect((await readExperience(owner.id)).experience).toBe(experience);
  });

  // Issue #1296's third scenario.
  test("a late recurring check-off takes back the damage and heals everyone", async () => {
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
    await seedFight(member, SNOOZE_IMP.id, HEALTH_SINCE);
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

    expect(missed(activity, quest)[0]).toStrictEqual(
      expect.objectContaining({ tasks: ["Stretch"] }),
    );
    expect(activity.health).toBe(
      ownerBefore.health + SNOOZE_IMP.missedRecurring + HEALING,
    );
    expect(healing(activity, quest)).toStrictEqual([
      expect.objectContaining({
        kind: "healing",
        task: "Floss",
        health: HEALING,
        experience: 0,
        at: NOW,
      }),
    ]);
    expect(theirs.health).toBe(
      memberBefore.health + SNOOZE_IMP.missedRecurring + HEALING,
    );
    expect(activity.fight?.hitPointsLeft).toBe(SNOOZE_IMP.hitPoints);
    expect(theirs.fight?.hitPointsLeft).toBe(SNOOZE_IMP.hitPoints - 1);

    await markFloss(morningQuest, "2026-03-09", false);

    expect((await readActivity(owner.id, NOW)).health).toBe(ownerBefore.health);
    expect((await readActivity(member.id, NOW)).health).toBe(
      memberBefore.health,
    );
  });

  test("unchecking takes back healing outside a fight", async () => {
    const setup = await morning();
    const { owner, quest } = setup;
    await atFixedInstants(setup, false);
    const startedAt = new Date("2026-01-01T00:00:00Z");
    await getDb()
      .update(listItems)
      .set({ createdAt: startedAt, recurringSince: startedAt })
      .where(eq(listItems.questId, quest.id));
    await seedFight(owner, SNOOZE_IMP.id, startedAt);

    await markFloss(setup, "2026-03-09", true);
    const healed = await readActivity(owner.id, NOW);

    expect(healed.health).toBe(HEALING);
    expect(healed.fight).toBeUndefined();
    expect(healing(healed, quest)).toStrictEqual([
      expect.objectContaining({ task: "Floss", health: HEALING }),
    ]);

    await markFloss(setup, "2026-03-09", false);

    expect((await readActivity(owner.id, NOW)).health).toBe(0);
  });

  test("an earlier timed quest fight shares one deadline and releases its slot on expiration", async () => {
    const { owner, quest } = await morning();
    const member = await testUser();
    await addMember(owner, quest.id, member);
    const started = await testDatabaseTime();
    await seedFight(owner, BURNOUT_WISP.id, started, { quest: quest.id });

    const { fight } = await readActivityNow(owner.id);
    requireTestCondition(
      fight?.deadline !== undefined,
      "The timed fight started",
    );

    expect(fight.deadline.timeLeft).toBeGreaterThan(0);

    const { questFights } = await readActivityNow(member.id);
    const [memberFight] = questFights;

    expect(memberFight?.id).toBe(fight.id);
    expect(memberFight?.deadline?.at).toStrictEqual(fight.deadline.at);

    // Move the fight as a whole into the past so the action's real clock
    // sees an expiration without the test waiting for one.
    const db = getDb();
    const startedAt = await testDatabaseTime(-PAST_FIGHT_DAYS);
    const deadline = await testDatabaseTime(-2);
    await db
      .update(fightRecords)
      .set({ startedAt, deadline })
      .where(eq(fightRecords.id, fight.id));
    await db
      .update(fighters)
      .set({ joinedAt: startedAt })
      .where(eq(fighters.fightId, fight.id));

    await expect(
      changeFight(member.id, {
        kind: "join",
        fight: fight.id,
        quest: quest.id,
      }),
    ).resolves.toBe(false);
    await expect(
      changeFight(owner.id, { kind: "start", monster: SKELETON.id }),
    ).resolves.toBe(true);

    const visibleToMember = await readActivityNow(member.id);

    expect(visibleToMember.questFights).toStrictEqual([]);
    expect(visibleToMember.questFightResults.get(quest.id)).toMatchObject({
      monster: BURNOUT_WISP,
      outcome: "expired",
    });
    await expect(
      changeFight(member.id, {
        kind: "start",
        monster: SKELETON.id,
        quest: quest.id,
      }),
    ).resolves.toBe(true);
    expect((await readActivityNow(member.id)).fight?.deadline).toBeUndefined();
  });

  test("a fighter takes no damage and deals no hits before joining a quest fight", async () => {
    const setup = await morning();
    const { owner, quest, floss } = setup;
    await atFixedInstants(setup, false);
    const member = await testUser();
    await addMember(owner, quest.id, member);
    await getDb()
      .update(questMembers)
      .set({ joinedAt: HEALTH_SINCE })
      .where(eq(questMembers.userId, member.id));
    const fight = await seedFight(owner, SNOOZE_IMP.id, HEALTH_SINCE, {
      quest: quest.id,
      members: [member],
    });
    await getDb()
      .update(fighters)
      .set({ joinedAt: new Date("2026-03-09T00:00:00Z") })
      .where(eq(fighters.userId, member.id));
    await checkOffAt(
      member,
      quest,
      { id: floss.id, number: floss.taskNumber ?? 0 },
      {
        at: new Date("2026-03-08T12:00:00Z"),
        timeZone: "UTC",
        cadence: DAILY,
      },
    );
    const activity = await readActivity(member.id, NOW);

    expect(missed(activity, quest)).toHaveLength(1);
    expect(activity.health).toBe(MAX_HEALTH - 2 * SNOOZE_IMP.missedRecurring);
    expect(activity.fight).toMatchObject({
      id: fight,
      hitPointsLeft: SNOOZE_IMP.hitPoints,
    });
  });

  test("starting, fleeing and undoing a fight expire the Badlands fight read", async () => {
    const { owner } = await morning();
    function read(): Promise<BadlandsView> {
      return readBadlands(owner.id, undefined);
    }

    await expect(
      changeFight(owner.id, { kind: "start", monster: SNOOZE_IMP.id }),
    ).resolves.toBe(false);

    await expect(
      writeExpiresRead(read, () =>
        changeFight(owner.id, { kind: "start", monster: SKELETON.id }),
      ),
    ).resolves.toBe(true);

    const { fight } = await read();
    requireTestCondition(fight !== undefined, "The fight did not start");

    await expect(
      writeExpiresRead(read, () =>
        changeFight(owner.id, { kind: "flee", fight: fight.id }),
      ),
    ).resolves.toBe(true);
    await expect(
      writeExpiresRead(read, () =>
        changeFight(owner.id, { kind: "undo-flee", fight: fight.id }),
      ),
    ).resolves.toBe(true);
  });

  test("a recurring check-off expires both health reads and Undo restores the original healing", async () => {
    const morningQuest = await morning();
    const { owner, quest, stretch, tasksList } = morningQuest;
    const member = await testUser();
    await addMember(owner, quest.id, member);
    await healthFromTwoDaysAgo(member);
    const yesterday = await testDatabaseTime(-1);
    await seedFight(owner, SKELETON.id, yesterday);
    await seedFight(member, SKELETON.id, yesterday);
    const wounded = MAX_HEALTH - SKELETON.bite;

    await expect(
      writeExpiresRead(
        () => readActivityNow(owner.id),
        () => check(morningQuest, stretch, true, member),
      ),
    ).resolves.toBe(true);
    expect((await readActivityNow(owner.id)).health).toBe(wounded + HEALING);
    expect((await readActivityNow(member.id)).health).toBe(wounded + HEALING);

    await expect(
      writeExpiresRead(
        () => readActivityNow(member.id),
        () => check(morningQuest, stretch, false),
      ),
    ).resolves.toBe(true);

    const list = (await readLists(owner.id, quest.id)).find(
      ({ id }) => id === tasksList,
    );
    requireTestCondition(list !== undefined, "Tasks scroll exists");

    expect((await readActivityNow(owner.id)).health).toBe(wounded);
    expect((await readActivityNow(member.id)).health).toBe(wounded);

    const laterMember = await testUser();
    await addMember(owner, quest.id, laterMember);
    await healthFromTwoDaysAgo(laterMember);
    await seedFight(laterMember, SKELETON.id, yesterday);

    expect(
      (
        await writeListContents(owner.id, quest.id, tasksList, {
          kind: "undo",
          version: list.version,
        })
      ).result,
    ).toBe("saved");
    expect((await readActivityNow(owner.id)).health).toBe(wounded + HEALING);
    expect((await readActivityNow(member.id)).health).toBe(wounded + HEALING);
    expect((await readActivityNow(laterMember.id)).health).toBe(wounded);
  });

  test("concurrent starts only allow one Badlands fight", async () => {
    const { owner } = await morning();
    const started = await Promise.all([
      changeFight(owner.id, { kind: "start", monster: SKELETON.id }),
      changeFight(owner.id, { kind: "start", monster: SKELETON.id }),
    ]);

    expect(started.filter((each) => each)).toHaveLength(1);
    expect((await readActivityNow(owner.id)).fight).toBeDefined();
  });

  test("an uncheck removes an earlier slaying without reopening its slot", async () => {
    const morningQuest = await morning();
    const { owner, quest, floss } = morningQuest;
    await atFixedInstants(morningQuest);
    const moments = Array.from(
      { length: SNOOZE_IMP.hitPoints },
      (_, index) => ({
        at: new Date(`${addDays("2026-03-08", index)}T12:00:00Z`),
        timeZone: "UTC",
        cadence: DAILY,
      }),
    );
    await checkOffAt(
      owner,
      quest,
      { id: floss.id, number: floss.taskNumber ?? 0 },
      ...moments,
    );
    const slain = await readActivityNow(owner.id);

    expect(slain.fightResult?.outcome).toBe("slaying");
    expect(slain.experience.slayingExperience).toBe(SNOOZE_IMP.hitPoints);
    await expect(
      changeFight(owner.id, {
        kind: "start",
        monster: SKELETON.id,
      }),
    ).resolves.toBe(true);

    await markFloss(morningQuest, "2026-03-08", false);
    const { fight, experience, health } = await readActivityNow(owner.id);

    expect(fight?.monster.id).toBe(SKELETON.id);
    expect(experience.slayingExperience).toBe(0);
    expect(experience.experience).toBe(
      slain.experience.experience -
        EVENT_KIND_WEIGHTS["checking-off"] -
        SNOOZE_IMP.hitPoints,
    );
    expect(health).toBeLessThan(slain.health);
  });

  test("a completed quest does no damage", async () => {
    const { owner, quest } = await morning();

    await expect(
      changeFight(owner.id, { kind: "start", monster: SKELETON.id }),
    ).resolves.toBe(true);

    await changeQuestStatus(owner.id, {
      questId: quest.id,
      fromStatus: "active",
      toStatus: "completed",
      revision: quest.statusRevision,
    });
    const activity = await readActivityNow(owner.id);

    expect(missed(activity, quest)).toStrictEqual([]);
    expect(activity.atStake).toStrictEqual([
      expect.objectContaining({ kind: "bite", health: -SKELETON.bite }),
    ]);
    expect(activity.health).toBe(MAX_HEALTH);
  });
});

describe("Badlands quest access", () => {
  test("uses the Badlands fight when the requested quest is missing", async () => {
    const { owner } = await morning();
    await changeFight(owner.id, { kind: "start", monster: SKELETON.id });
    const view = await readBadlands(owner.id, crypto.randomUUID());

    expect(view.quest).toBeUndefined();
    expect(view.fight?.monster.name).toBe(SKELETON.name);
  });

  test("uses the Badlands fight when the requested quest is closed to the reader", async () => {
    const { owner } = await morning();
    const other = await morning();
    await changeFight(owner.id, { kind: "start", monster: SKELETON.id });
    await changeFight(other.owner.id, {
      kind: "start",
      quest: other.quest.id,
      monster: SKELETON.id,
    });
    const view = await readBadlands(owner.id, other.quest.id);

    expect(view.quest).toBeUndefined();
    expect(view.fight?.monster.name).toBe(SKELETON.name);
  });
});

describe("fight blockers", () => {
  test("a member fighting at Home is told to flee there before joining", async () => {
    const { owner, quest } = await morning();
    const member = await testUser();
    await addMember(owner, quest.id, member);
    await changeFight(owner.id, {
      kind: "start",
      quest: quest.id,
      monster: SKELETON.id,
    });
    await changeFight(member.id, { kind: "start", monster: SKELETON.id });
    const activity = await readActivityNow(member.id);
    requireTestCondition(activity.fight !== undefined, "No Badlands fight");

    expect(fightView(activity, quest).blockers).toStrictEqual([
      {
        text: FIGHTS_COPY.fleeToJoin(activity.fight),
        action: { label: FIGHTS_COPY.fightOnHome, href: "/" },
      },
    ]);
  });
});

describe("quest fight replay", () => {
  test.each(["owner", "member"] as const)(
    "shared fight writes expire the %s's reads",
    async (reader) => {
      const setup = await morning();
      const { owner, quest, stretch } = setup;
      const member = await testUser();
      await addMember(owner, quest.id, member);
      const { [reader]: viewer } = { owner, member };
      function read(): Promise<Activity> {
        return readActivityNow(viewer.id);
      }

      await expect(
        writeExpiresRead(read, () =>
          changeFight(owner.id, {
            kind: "start",
            monster: SKELETON.id,
            quest: quest.id,
          }),
        ),
      ).resolves.toBe(true);

      const {
        questFights: [fight],
      } = await read();
      requireTestCondition(
        fight !== undefined,
        "The shared fight did not start",
      );
      const join = { kind: "join", fight: fight.id, quest: quest.id } as const;

      await expect(
        writeExpiresRead(read, () => changeFight(member.id, join)),
      ).resolves.toBe(true);
      expect((await read()).fight?.fighters).toHaveLength(2);

      await expect(
        writeExpiresRead(read, () => check(setup, stretch, true, member)),
      ).resolves.toBe(true);
      expect((await read()).fight?.hitPointsLeft).toBe(SKELETON.hitPoints - 2);
      await expect(
        writeExpiresRead(read, () => check(setup, stretch, false)),
      ).resolves.toBe(true);
      await expect(
        writeExpiresRead(read, () =>
          changeFight(member.id, {
            kind: "flee",
            fight: fight.id,
            quest: quest.id,
          }),
        ),
      ).resolves.toBe(true);
      expect((await read()).questFights[0]?.fighters).toHaveLength(1);
      await expect(
        writeExpiresRead(read, () =>
          changeFight(member.id, {
            kind: "undo-flee",
            fight: fight.id,
            quest: quest.id,
          }),
        ),
      ).resolves.toBe(true);
      expect((await read()).fight?.fighters).toHaveLength(2);
      await expect(
        writeExpiresRead(read, () =>
          removeFromQuest(owner.id, { questId: quest.id, person: member.id }),
        ),
      ).resolves.toBe(true);
      await expect(
        writeExpiresRead(read, () => addMember(owner, quest.id, member)),
      ).resolves.toBe(true);
      expect((await read()).questFights[0]?.fighters).toHaveLength(1);
      await expect(
        writeExpiresRead(read, () => changeFight(member.id, join)),
      ).resolves.toBe(true);

      const rejoined = await readActivityNow(member.id);

      expect(rejoined.fight?.fighters).toHaveLength(2);
      expect(
        entries(rejoined, quest).filter(({ kind }) => kind === "fight-started"),
      ).toHaveLength(2);
      await expect(
        writeExpiresRead(read, () =>
          changeQuestStatus(owner.id, {
            questId: quest.id,
            fromStatus: "active",
            toStatus: "completed",
            revision: quest.statusRevision,
          }),
        ),
      ).resolves.toBe(true);
    },
  );

  test("a former member's name change expires the fight start shown to current participants", async () => {
    const { owner, quest } = await morning();
    const starter = await testUser();
    const member = await testUser();
    await addMember(owner, quest.id, starter);
    await addMember(owner, quest.id, member);
    const fight = await seedFight(
      starter,
      BURNOUT_WISP.id,
      await testDatabaseTime(),
      {
        quest: quest.id,
        members: [owner, member],
      },
    );

    expect((await readActivityNow(owner.id)).fight?.id).toBe(fight);

    await removeFromQuest(owner.id, { questId: quest.id, person: starter.id });

    await expect(
      writeExpiresRead(
        () => readActivityNow(owner.id),
        () => saveUserName(starter.id, "Alex"),
      ),
    ).resolves.toBe(true);
    await expect(
      writeExpiresRead(
        () => readActivityNow(member.id),
        () => saveUserName(starter.id, "Jamie"),
      ),
    ).resolves.toBe(true);

    const log = entries(await readActivityNow(owner.id), quest);

    expect(log).toContainEqual(
      expect.objectContaining({ kind: "fight-started", actor: "Jamie" }),
    );
  });

  test("members cannot start two quest fights concurrently", async () => {
    const { owner, quest } = await morning();
    const member = await testUser();
    await addMember(owner, quest.id, member);
    const started = await Promise.all(
      [owner, member].map(({ id }) =>
        changeFight(id, {
          kind: "start",
          monster: SKELETON.id,
          quest: quest.id,
        }),
      ),
    );

    expect(started.filter((each) => each)).toHaveLength(1);

    const [a, b] = await Promise.all(
      [owner, member].map(({ id }) => readActivityNow(id)),
    );

    requireTestCondition(
      a !== undefined && b !== undefined,
      "Both fighters must have activity",
    );

    expect(a.questFights).toHaveLength(1);
    expect(b.questFights[0]?.id).toBe(a.questFights[0]?.id);
    expect(
      [a.fight, b.fight].filter((fight) => fight !== undefined),
    ).toHaveLength(1);
  });

  test("concurrent Home start and quest Join give a user one fight", async () => {
    const { owner, quest } = await morning();
    const member = await testUser();
    await addMember(owner, quest.id, member);
    const fight = await seedFight(
      member,
      BURNOUT_WISP.id,
      await testDatabaseTime(),
      {
        quest: quest.id,
      },
    );
    const outcomes = await Promise.all([
      changeFight(owner.id, { kind: "start", monster: SKELETON.id }),
      changeFight(owner.id, { kind: "join", fight, quest: quest.id }),
    ]);

    expect(outcomes.filter(Boolean)).toHaveLength(1);

    const { fight: current } = await readActivityNow(owner.id);

    expect([
      current?.monster.id === SKELETON.id,
      current?.id === fight,
    ]).toStrictEqual(outcomes);
  });

  test.each<"owner" | "member">(["owner", "member"])(
    "the deciding quest hit expires the %s's Bestiary and replay takes back the slaying after unchecking",
    async (reader) => {
      expect.hasAssertions();

      const setup = await morning();
      const { owner, quest, floss } = setup;
      const member = await testUser();
      const departed = await testUser();
      await addMember(owner, quest.id, member);
      await addMember(owner, quest.id, departed);
      await atFixedInstants(setup, false);
      await getDb()
        .update(questMembers)
        .set({ joinedAt: HEALTH_SINCE })
        .where(eq(questMembers.questId, quest.id));
      const fight = await seedFight(owner, SNOOZE_IMP.id, HEALTH_SINCE, {
        quest: quest.id,
        members: [member, departed],
      });
      await getDb()
        .update(fighters)
        .set({ reason: "fled", leftAt: new Date("2026-03-08T01:00:00Z") })
        .where(
          and(eq(fighters.fightId, fight), eq(fighters.userId, departed.id)),
        );
      await checkOffAt(
        member,
        quest,
        { id: floss.id, number: floss.taskNumber ?? 0 },
        ...Array.from({ length: SNOOZE_IMP.hitPoints }, (_, index) => ({
          at: new Date(`${addDays("2026-03-08", index)}T12:00:00Z`),
          timeZone: "UTC",
          cadence: DAILY,
        })),
      );
      const { [reader]: viewer } = { owner, member };
      async function read(): Promise<Bestiary> {
        return (await readActivityNow(viewer.id)).bestiary;
      }

      expect((await read()).total).toBe(1);

      const activeFighter = await readActivityNow(viewer.id);

      expect(fightView(activeFighter, quest).result?.outcome).toBe("slaying");
      expect(activeFighter.experience.slayingExperience).toBe(
        SNOOZE_IMP.hitPoints,
      );
      expect(entries(activeFighter, quest)).toContainEqual(
        expect.objectContaining({ kind: "slaying", fightId: fight }),
      );

      const earlyDeparture = await readActivityNow(departed.id);

      expect(fightView(earlyDeparture, quest).result).toMatchObject({
        outcome: "slaying",
        yours: undefined,
        experience: 0,
      });
      expect(fightView(earlyDeparture).result).toBeUndefined();
      expect(earlyDeparture.bestiary.total).toBe(0);
      expect(earlyDeparture.experience.slayingExperience).toBe(0);
      expect(entries(earlyDeparture, quest)).not.toContainEqual(
        expect.objectContaining({ kind: "slaying" }),
      );

      await expect(
        writeExpiresRead(read, () =>
          markFloss(setup, "2026-03-08", false, member),
        ),
      ).resolves.toBe(true);
      expect((await read()).total).toBe(0);

      // Replay at the last hit before later missed days can end the fight.
      const lastHitDay = addDays("2026-03-08", SNOOZE_IMP.hitPoints - 1);
      const restored = await readActivity(
        viewer.id,
        new Date(`${lastHitDay}T12:00:00Z`),
      );

      expect(fightView(restored, quest).fight).toMatchObject({
        id: fight,
        hitPointsLeft: 1,
      });
      expect(fightView(restored, quest).result).toBeUndefined();
      expect(restored.experience.slayingExperience).toBe(0);
      expect(entries(restored, quest)).not.toContainEqual(
        expect.objectContaining({ kind: "slaying" }),
      );
      await expect(
        writeExpiresRead(read, () =>
          markFloss(setup, "2026-03-08", true, member),
        ),
      ).resolves.toBe(true);
      expect((await read()).total).toBe(1);

      await expect(
        changeFight(member.id, {
          kind: "start",
          monster: SKELETON.id,
          quest: quest.id,
        }),
      ).resolves.toBe(true);

      await markFloss(setup, "2026-03-08", false, member);
      const activities = await Promise.all(
        [owner, member].map(({ id }) => readActivityNow(id)),
      );
      for (const { bestiary, experience, questFights } of activities) {
        expect(bestiary.total).toBe(0);
        expect(experience.slayingExperience).toBe(0);
        expect(questFights[0]?.monster.id).toBe(SKELETON.id);
      }
      await removeFromQuest(owner.id, { questId: quest.id, person: member.id });
      const formerMember = await readActivityNow(member.id);

      expect(formerMember.experience.slayingExperience).toBe(0);
      expect(formerMember.questFights).toStrictEqual([]);
      expect(
        formerMember.bestiary.rows.find(
          ({ monster }) => monster.id === SNOOZE_IMP.id,
        )?.slayings,
      ).toBeUndefined();
    },
  );
});

describe("word hits from saved prose", () => {
  test("counts only words that raise the quest day's high", async () => {
    const { owner, quest } = await morning();
    const monster = fixtureMonster("spine-beetle");
    const essay = await saveList(owner.id, quest.id, {
      type: "essay",
      name: "Chapter 2",
    });
    requireTestCondition(
      typeof essay === "object" && "id" in essay,
      "The essay did not save",
    );
    const address = { questId: quest.id, essayId: essay.id };
    const midnight = startOfDate(
      localDate(await testDatabaseTime(), "UTC"),
      "UTC",
    );
    const hourMs = 3_600_000;
    const firstSaveHour = 9;
    const cutHour = 10;
    const rewriteHour = 11;
    const readHour = 12;
    await seedFight(owner, monster.id, midnight);

    const initialWords = 120;
    const high = 200;
    const first = await saveParagraph(
      owner.id,
      address,
      { text: "draft ".repeat(initialWords).trim() },
      new Date(midnight.getTime() + firstSaveHour * hourMs),
    );
    requireTestCondition(
      first.kind === "saved" && first.current !== undefined,
      "The paragraph did not save",
    );
    const { id, version } = first.current;
    const cut = await saveParagraph(
      owner.id,
      address,
      { id, version, text: "draft" },
      new Date(midnight.getTime() + cutHour * hourMs),
    );
    requireTestCondition(
      cut.kind === "saved" && cut.current !== undefined,
      "The cut did not save",
    );
    const rewrite = await saveParagraph(
      owner.id,
      address,
      { id, version: cut.current.version, text: "draft ".repeat(high).trim() },
      new Date(midnight.getTime() + rewriteHour * hourMs),
    );

    expect(rewrite.kind).toBe("saved");

    const { days, fight } = await readActivity(
      owner.id,
      new Date(midnight.getTime() + readHour * hourMs),
    );
    const remainingHitPoints = 8;

    expect(fight?.hitPointsLeft).toBe(remainingHitPoints);
    expect(
      days[0]?.entries.filter(({ kind }) => kind === "word-save"),
    ).toMatchObject([
      { words: 120, experience: 1 },
      { words: 80, experience: 1 },
    ]);
  });
});
