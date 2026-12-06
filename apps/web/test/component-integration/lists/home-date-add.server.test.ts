// "use_case_home_add_date" in use-cases/home.md, against the database: the
// Dates lists Home's Coming Up offers, each with its quest's today, and the
// one its menu starts on.

import { describe, expect, test } from "vitest";
import type { User } from "@/accounts/users-store.ts";
import type { QuestId } from "@/ids.ts";
import { readDateLists, readQuestToday } from "@/lists/date-store.ts";
import type { ListId } from "@/lists/list.ts";
import { writeListContents } from "@/lists/list-item-store.ts";
import { readLists, saveList } from "@/lists/list-store.ts";
import { changeQuestStatus } from "@/quests/quest-status-store.ts";
import { ensureLife, listQuests } from "@/quests/store.ts";
import { addMember } from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

interface Destination {
  readonly questId: QuestId;
  readonly id: ListId;
}

// A new Dates list in the quest.
async function datesList(
  owner: User,
  questId: QuestId,
  name: string,
): Promise<Destination> {
  const list = await saveList(owner.id, questId, { name, type: "date" });
  requireTestCondition(
    typeof list === "object" && "id" in list,
    `${name} was not saved`,
  );
  return { questId, id: list.id };
}

// The user's Life's Dates list, making their Life if they have none.
async function lifeDates(user: User): Promise<Destination> {
  await ensureLife(user.id);
  const life = (await listQuests(user.id)).find((quest) => quest.life);
  requireTestCondition(life !== undefined, "No Life was made");
  const dates = (await readLists(user.id, life.id)).find(
    ({ type }) => type === "date",
  );
  requireTestCondition(dates !== undefined, "Life has no Dates list");
  return { questId: life.id, id: dates.id };
}

async function addDate(
  actor: User,
  list: Destination,
  text: string,
): ReturnType<typeof writeListContents> {
  const day = await readQuestToday(actor.id, list.questId);
  requireTestCondition(day !== undefined, "The quest has no today");
  return writeListContents(actor.id, list.questId, list.id, {
    kind: "add",
    text,
    day,
  });
}

describe("use_case_home_add_date", () => {
  test("offers the Dates lists of Active quests open to the user, with each quest's today, oldest quest first", async () => {
    const owner = await testUser();
    const other = await testUser();
    const life = await lifeDates(owner);
    const data = testData(owner);
    const thesis = await data.quest("Thesis");
    const deadlines = await datesList(owner, thesis.id, "Deadlines");
    const talks = await datesList(owner, thesis.id, "Talks");
    const done = await data.quest("Done");
    await datesList(owner, done.id, "Old");
    await changeQuestStatus(owner.id, {
      questId: done.id,
      revision: 0,
      fromStatus: "active",
      toStatus: "completed",
    });
    const band = await testData(other).quest("Band");
    const gigs = await datesList(other, band.id, "Gigs");
    await addMember(other, band.id, owner);
    const today = await readQuestToday(owner.id, thesis.id);

    const { choices, defaultList } = await readDateLists(owner.id);

    expect(
      choices.map(({ questName, name, id }) => ({ questName, name, id })),
    ).toStrictEqual([
      { questName: "Life", name: "Dates", id: life.id },
      { questName: "Thesis", name: "Deadlines", id: deadlines.id },
      { questName: "Thesis", name: "Talks", id: talks.id },
      { questName: "Band", name: "Gigs", id: gigs.id },
    ]);
    expect(choices[1]?.today).toBe(today);
    expect(defaultList).toBe(life.id);
  });

  test("starts on the list of the user's newest date, ignoring other people's, and falls back to Life's Dates list", async () => {
    const owner = await testUser();
    const member = await testUser();
    const life = await lifeDates(member);
    const latest = await datesList(
      member,
      (await testData(member).quest("Trips")).id,
      "Flights",
    );
    const shared = await datesList(
      owner,
      (await testData(owner).quest("Band")).id,
      "Gigs",
    );
    await addMember(owner, shared.questId, member);
    await addDate(member, latest, "Fly to Lisbon");
    await addDate(owner, shared, "Open mic");

    expect((await readDateLists(member.id)).defaultList).toBe(latest.id);

    await changeQuestStatus(member.id, {
      questId: latest.questId,
      revision: 0,
      fromStatus: "active",
      toStatus: "completed",
    });

    expect((await readDateLists(member.id)).defaultList).toBe(life.id);
  });

  test("without a Dates list there is nothing to offer", async () => {
    const owner = await testUser();
    await testData(owner).quest("Garden");

    await expect(readDateLists(owner.id)).resolves.toStrictEqual({
      choices: [],
      defaultList: undefined,
    });
  });

  test("a new date expires the menu's start for the user who added it", async () => {
    const owner = await testUser();
    await lifeDates(owner);
    const trips = await datesList(
      owner,
      (await testData(owner).quest("Trips")).id,
      "Flights",
    );

    await expect(
      writeExpiresRead(
        () => readDateLists(owner.id),
        () => addDate(owner, trips, "Fly to Lisbon"),
      ),
    ).resolves.toBe(true);
    expect((await readDateLists(owner.id)).defaultList).toBe(trips.id);
  });
});
