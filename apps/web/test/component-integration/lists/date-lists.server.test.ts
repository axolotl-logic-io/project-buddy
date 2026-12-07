// "use_case_date_lists" in use-cases/lists.md and "use_case_home_dates" in
// use-cases/home.md, against the database: a Dates list keeps each date's
// day, in day order, through every change a list item takes; and Home's
// Coming up reads the dates of today or later in the Active quests open
// to the user. The database's clock is real, so each day is counted from
// the quest's today as the database reads it.

import { describe, expect, test } from "vitest";
import type { User } from "@/accounts/users-store.ts";
import { saveTimeZone } from "@/accounts/users-store.ts";
import { readExperience } from "@/experience/experience-store.ts";
import type { QuestId } from "@/ids.ts";
import { readComingUp, readQuestToday } from "@/lists/date-store.ts";
import type { ListId } from "@/lists/list.ts";
import type { ListItemChange } from "@/lists/list-item.ts";
import {
  readListItemsNow,
  writeListContents,
} from "@/lists/list-item-store.ts";
import { type List, readLists, saveList } from "@/lists/list-store.ts";
import { changeQuestStatus } from "@/quests/quest-status-store.ts";
import { addDays, type LocalDate } from "@/streaks/streaks.ts";
import {
  addMember,
  addRemovedMember,
} from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

// How many days from the quest's today each date is, as in the issue's
// Background, where today is 30 November 2026.
const COMMITTEE = -12;
const YESTERDAY = -1;
const TOMORROW = 1;
const ABSTRACT = 3;
const VENUE = 4;
const DRAFT = 5;
const BIRTHDAY = 12;
const GRANT = 46;
const LATER = 60;
// The longest a date's text can be.
const LONGEST = 200;

interface Thesis {
  readonly owner: User;
  readonly questId: QuestId;
  readonly deadlines: List;
  readonly today: LocalDate;
  // Runs a change on Deadlines as the owner, answering what it saved.
  readonly change: (
    change: ListItemChange,
  ) => ReturnType<typeof writeListContents>;
}

// The list, saved, or a failure.
function saved(list: Awaited<ReturnType<typeof saveList>>): List {
  if (typeof list !== "object" || !("id" in list)) {
    throw new Error("The list was not saved");
  }
  return list;
}

// An owner's quest "Thesis" with a Dates list "Deadlines", and its today.
async function thesis(name = "Thesis"): Promise<Thesis> {
  const owner = await testUser();
  const quest = await testData(owner).quest(name);
  const deadlines = saved(
    await saveList(owner.id, quest.id, { name: "Deadlines", type: "date" }),
  );
  const today = await readQuestToday(owner.id, quest.id);
  if (today === undefined) {
    throw new Error("The quest has no today");
  }
  return {
    owner,
    questId: quest.id,
    deadlines,
    today,
    change: (change: ListItemChange) =>
      writeListContents(owner.id, quest.id, deadlines.id, change),
  };
}

// Adds the dates in turn, so ties keep the order they were added in.
async function addDates(
  { change }: Thesis,
  dates: readonly (readonly [string, LocalDate])[],
): Promise<void> {
  await dates.reduce(async (previous, [text, day]) => {
    await previous;
    await change({ kind: "add", text, day });
  }, Promise.resolve());
}

async function datesOf(
  owner: User,
  questId: QuestId,
  listId: ListId,
): Promise<readonly { readonly text: string; readonly day: string | null }[]> {
  const items = await readListItemsNow(owner.id, questId, listId);
  return items.map(({ text, day }) => ({ text, day }));
}

describe("date lists", () => {
  test("use_case_date_lists: dates sort by day, ties in the order added, and a date without a day is today's", async () => {
    const setup = await thesis();
    const { owner, questId, deadlines, today, change } = setup;
    await addDates(setup, [
      ["Grant deadline", addDays(today, GRANT)],
      ["Committee meeting", addDays(today, COMMITTEE)],
      ["Conference abstract due", addDays(today, ABSTRACT)],
      ["Advisor check-in", today],
      ["Room booking", addDays(today, ABSTRACT)],
    ]);
    await change({ kind: "add", text: "Print the draft" });

    await expect(datesOf(owner, questId, deadlines.id)).resolves.toStrictEqual([
      { text: "Committee meeting", day: addDays(today, COMMITTEE) },
      { text: "Advisor check-in", day: today },
      { text: "Print the draft", day: today },
      { text: "Conference abstract due", day: addDays(today, ABSTRACT) },
      { text: "Room booking", day: addDays(today, ABSTRACT) },
      { text: "Grant deadline", day: addDays(today, GRANT) },
    ]);
  });

  test("use_case_date_lists: Change date saves the text and the day together, and Undo puts them back", async () => {
    const setup = await thesis();
    const { owner, questId, deadlines, today, change } = setup;
    await addDates(setup, [
      ["Abstract due", addDays(today, ABSTRACT)],
      ["Grant deadline", addDays(today, GRANT)],
    ]);
    const [abstract] = await readListItemsNow(owner.id, questId, deadlines.id);
    requireTestCondition(abstract !== undefined, "The date was not added");
    const before = (await readExperience(owner.id)).counts.adding;

    const changed = await change({
      kind: "date",
      id: abstract.id,
      text: "Conference abstract due",
      day: addDays(today, LATER),
    });

    expect(changed.result).toBe("saved");
    await expect(datesOf(owner, questId, deadlines.id)).resolves.toStrictEqual([
      { text: "Grant deadline", day: addDays(today, GRANT) },
      { text: "Conference abstract due", day: addDays(today, LATER) },
    ]);
    // Changing a date's day earns nothing.
    expect((await readExperience(owner.id)).counts.adding).toBe(before);
    // The same text and day change nothing.
    expect(
      (
        await change({
          kind: "date",
          id: abstract.id,
          text: "Conference abstract due",
          day: addDays(today, LATER),
        })
      ).result,
    ).toBe("unchanged");
    // A date takes one line of up to 200 characters.
    expect(
      (
        await change({
          kind: "date",
          id: abstract.id,
          text: "x".repeat(LONGEST + 1),
          day: today,
        })
      ).result,
    ).toBe("invalid-text");

    const version = changed.list?.version;
    requireTestCondition(version !== undefined, "Missing change version");

    expect((await change({ kind: "undo", version })).result).toBe("saved");
    await expect(datesOf(owner, questId, deadlines.id)).resolves.toStrictEqual([
      { text: "Abstract due", day: addDays(today, ABSTRACT) },
      { text: "Grant deadline", day: addDays(today, GRANT) },
    ]);
  });

  test("use_case_date_lists: adding a date earns 1 experience", async () => {
    const setup = await thesis();
    const before = (await readExperience(setup.owner.id)).counts.adding;
    await setup.change({ kind: "add", text: "Defense", day: setup.today });

    expect((await readExperience(setup.owner.id)).counts.adding).toBe(
      before + 1,
    );
  });

  test("use_case_date_lists: a list that isn't a Dates list takes no day", async () => {
    const setup = await thesis();
    const { owner, questId } = setup;
    const [tasks] = await readLists(owner.id, questId);
    requireTestCondition(tasks !== undefined, "The quest has no Tasks list");
    await writeListContents(owner.id, questId, tasks.id, {
      kind: "add",
      text: "Sweep",
      day: setup.today,
    });
    const [sweep] = await readListItemsNow(owner.id, questId, tasks.id);
    requireTestCondition(sweep !== undefined, "The task was not added");

    expect(sweep.day).toBeNull();
    expect(
      (
        await writeListContents(owner.id, questId, tasks.id, {
          kind: "date",
          id: sweep.id,
          text: "Sweep",
          day: setup.today,
        })
      ).result,
    ).toBe("unchanged");
  });

  test("use_case_date_lists: a split keeps the day, and a move into a Dates list takes the day chosen", async () => {
    const setup = await thesis();
    const { owner, questId, deadlines, today, change } = setup;
    await change({
      kind: "add",
      text: "Draft and submit",
      day: addDays(today, DRAFT),
    });
    const [draft] = await readListItemsNow(owner.id, questId, deadlines.id);
    requireTestCondition(draft !== undefined, "The date was not added");
    await change({ kind: "split", id: draft.id, texts: ["Draft", "Submit"] });

    await expect(datesOf(owner, questId, deadlines.id)).resolves.toStrictEqual([
      { text: "Draft", day: addDays(today, DRAFT) },
      { text: "Submit", day: addDays(today, DRAFT) },
    ]);

    const [tasks] = await readLists(owner.id, questId);
    requireTestCondition(tasks !== undefined, "The quest has no Tasks list");
    await writeListContents(owner.id, questId, tasks.id, {
      kind: "add",
      text: "Book the venue",
    });
    const [venue] = await readListItemsNow(owner.id, questId, tasks.id);
    requireTestCondition(venue !== undefined, "The task was not added");
    const moved = await writeListContents(owner.id, questId, tasks.id, {
      kind: "move",
      id: venue.id,
      destination: deadlines.id,
      day: addDays(today, VENUE),
    });

    expect(moved.result).toBe("saved");
    await expect(datesOf(owner, questId, deadlines.id)).resolves.toStrictEqual([
      { text: "Book the venue", day: addDays(today, VENUE) },
      { text: "Draft", day: addDays(today, DRAFT) },
      { text: "Submit", day: addDays(today, DRAFT) },
    ]);

    // Moved out of the Dates list, it drops its day.
    const [booked] = await readListItemsNow(owner.id, questId, deadlines.id);
    requireTestCondition(booked !== undefined, "The date was not moved");
    await change({ kind: "move", id: booked.id, destination: tasks.id });

    await expect(datesOf(owner, questId, tasks.id)).resolves.toStrictEqual([
      { text: "Book the venue", day: null },
    ]);
  });

  test("use_case_list_types: a date moved to another Dates list keeps its day", async () => {
    const setup = await thesis();
    const { owner, questId, deadlines, today, change } = setup;
    const birthdays = saved(
      await saveList(owner.id, questId, { name: "Birthdays", type: "date" }),
    );
    await change({
      kind: "add",
      text: "Draft and submit",
      day: addDays(today, DRAFT),
    });
    const [draft] = await readListItemsNow(owner.id, questId, deadlines.id);
    requireTestCondition(draft !== undefined, "The date was not added");

    const moved = await change({
      kind: "move",
      id: draft.id,
      destination: birthdays.id,
    });

    expect(moved.result).toBe("saved");
    await expect(datesOf(owner, questId, birthdays.id)).resolves.toStrictEqual([
      { text: "Draft and submit", day: addDays(today, DRAFT) },
    ]);
  });

  test("use_case_list_types: a list changed to Dates dates every item today, and changed away drops the days", async () => {
    const setup = await thesis();
    const { owner, questId, today } = setup;
    const someday = saved(
      await saveList(owner.id, questId, { name: "Someday", type: "plain" }),
    );
    await writeListContents(owner.id, questId, someday.id, {
      kind: "add",
      text: "Visit Lisbon",
    });

    saved(
      await saveList(
        owner.id,
        questId,
        { name: "Someday", type: "date" },
        { listId: someday.id },
      ),
    );

    await expect(datesOf(owner, questId, someday.id)).resolves.toStrictEqual([
      { text: "Visit Lisbon", day: today },
    ]);

    saved(
      await saveList(
        owner.id,
        questId,
        { name: "Someday", type: "plain" },
        { listId: someday.id },
      ),
    );

    await expect(datesOf(owner, questId, someday.id)).resolves.toStrictEqual([
      { text: "Visit Lisbon", day: null },
    ]);
  });

  test("use_case_home_dates: Coming up holds the dates of today or later in Active quests, in day order across quests", async () => {
    const setup = await thesis();
    const { owner, today } = setup;
    await addDates(setup, [
      ["Committee meeting", addDays(today, COMMITTEE)],
      ["Advisor check-in", today],
      ["Grant deadline", addDays(today, GRANT)],
    ]);
    const data = testData(owner);
    const life = await data.quest("Life");
    const birthdays = saved(
      await saveList(owner.id, life.id, { name: "Birthdays", type: "date" }),
    );
    await writeListContents(owner.id, life.id, birthdays.id, {
      kind: "add",
      text: "Mom's birthday",
      day: addDays(today, BIRTHDAY),
    });
    // A Completed quest's dates never show.
    const done = await data.quest("Done");
    const old = saved(
      await saveList(owner.id, done.id, { name: "Old", type: "date" }),
    );
    await writeListContents(owner.id, done.id, old.id, {
      kind: "add",
      text: "Old deadline",
      day: addDays(today, TOMORROW),
    });
    await changeQuestStatus(owner.id, {
      questId: done.id,
      fromStatus: "active",
      toStatus: "completed",
      revision: 0,
    });

    expect(
      (await readComingUp(owner.id)).map(({ text, day, quest }) => ({
        text,
        day,
        quest: quest.name,
      })),
    ).toStrictEqual([
      { text: "Advisor check-in", day: today, quest: "Thesis" },
      { text: "Mom's birthday", day: addDays(today, BIRTHDAY), quest: "Life" },
      { text: "Grant deadline", day: addDays(today, GRANT), quest: "Thesis" },
    ]);
  });

  test("use_case_home_dates: with no date of today or later, Coming up is empty", async () => {
    const setup = await thesis();
    await setup.change({
      kind: "add",
      text: "Committee meeting",
      day: addDays(setup.today, YESTERDAY),
    });

    await expect(readComingUp(setup.owner.id)).resolves.toStrictEqual([]);
  });

  test("use_case_home_dates: a member sees a shared quest's dates, and a removed member doesn't", async () => {
    const setup = await thesis();
    const { owner, questId, today } = setup;
    const [member, removed] = await Promise.all([testUser(), testUser()]);
    await addMember(owner, questId, member);
    await addRemovedMember(owner, questId, removed);
    await setup.change({ kind: "add", text: "Defense", day: today });

    await expect(readComingUp(member.id)).resolves.toMatchObject([
      { text: "Defense", day: today, today, quest: { id: questId } },
    ]);
    await expect(readComingUp(removed.id)).resolves.toStrictEqual([]);
    await expect(readQuestToday(removed.id, questId)).resolves.toBeUndefined();
  });

  test("use_case_home_dates: a new date expires the owner's and a member's Coming up", async () => {
    const setup = await thesis();
    const { owner, questId, today } = setup;
    const member = await testUser();
    await addMember(owner, questId, member);

    await expect(
      writeExpiresRead(
        () => Promise.all([readComingUp(owner.id), readComingUp(member.id)]),
        () => setup.change({ kind: "add", text: "Defense", day: today }),
      ),
    ).resolves.toBe(true);
    await expect(readComingUp(member.id)).resolves.toMatchObject([
      { text: "Defense" },
    ]);
  });

  test("use_case_date_lists: days follow the owner's time zone, so a time zone past midnight moves today", async () => {
    const setup = await thesis();
    const { owner, questId } = setup;
    // Twenty-six hours apart, so their todays always differ by a day or two.
    await saveTimeZone(owner.id, "Etc/GMT+12");
    const west = await readQuestToday(owner.id, questId);
    requireTestCondition(west !== undefined, "The quest has no today");
    await setup.change({ kind: "add", text: "Defense", day: west });

    await expect(readComingUp(owner.id)).resolves.toMatchObject([
      { text: "Defense" },
    ]);

    await expect(
      writeExpiresRead(
        () => Promise.all([readQuestToday(owner.id, questId)]),
        () => saveTimeZone(owner.id, "Etc/GMT-14"),
      ),
    ).resolves.toBe(true);

    const east = await readQuestToday(owner.id, questId);

    expect([
      addDays(west, TOMORROW),
      addDays(west, TOMORROW + TOMORROW),
    ]).toContain(east);
    // West's today is past in the east, so Home no longer shows it.
    await expect(readComingUp(owner.id)).resolves.toStrictEqual([]);
  });
});
