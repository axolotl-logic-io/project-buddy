// "use_case_home_add_prophecy" in use-cases/home.md, against the database: the
// Dates lists Home's Coming Up offers, each with its quest's today, and the
// one its menu starts on.

import { describe, expect, test } from "vitest";
import {
  readGrimoireToday,
  readPropheciesPassages,
} from "@/server/reads/passages/date-store.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import {
  changeGrimoireStatus,
  ensureLife,
  listGrimoires,
} from "@/server/writes/grimoires/store.ts";
import { savePassage } from "@/server/writes/passages/passage-store.ts";
import { writePassageContents } from "@/server/writes/passages/spell-store.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import type { GrimoireId } from "@/shared/domain/ids.ts";
import type { PassageId } from "@/shared/domain/passages/passage.ts";
import { addMember } from "../../support/grimoires/grimoire-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

interface Destination {
  readonly questId: GrimoireId;
  readonly id: PassageId;
}

// A new Dates list in the quest.
async function datesPassage(
  owner: User,
  questId: GrimoireId,
  name: string,
): Promise<Destination> {
  const list = await savePassage(owner.id, questId, { name, type: "date" });
  requireTestCondition(
    typeof list === "object" && "id" in list,
    `${name} was not saved`,
  );
  return { questId, id: list.id };
}

// The user's Life's Dates list, making their Life if they have none.
async function lifeDates(user: User): Promise<Destination> {
  await ensureLife(user.id);
  const life = (await listGrimoires(user.id)).find((quest) => quest.life);
  requireTestCondition(life !== undefined, "No Life was made");
  const dates = (await readPassages(user.id, life.id)).find(
    ({ type }) => type === "date",
  );
  requireTestCondition(dates !== undefined, "Life has no Dates list");
  return { questId: life.id, id: dates.id };
}

async function addDate(
  actor: User,
  list: Destination,
  text: string,
): ReturnType<typeof writePassageContents> {
  const day = await readGrimoireToday(actor.id, list.questId);
  requireTestCondition(day !== undefined, "The quest has no today");
  return writePassageContents(actor.id, list.questId, list.id, {
    kind: "add",
    text,
    day,
  });
}

describe("use_case_home_add_prophecy", () => {
  test("offers the Dates lists of Active quests open to the user, with each quest's today, oldest quest first", async () => {
    const owner = await testUser();
    const other = await testUser();
    const life = await lifeDates(owner);
    const data = testData(owner);
    const thesis = await data.quest("Thesis");
    const deadlines = await datesPassage(owner, thesis.id, "Deadlines");
    const talks = await datesPassage(owner, thesis.id, "Talks");
    const done = await data.quest("Done");
    await datesPassage(owner, done.id, "Old");
    await changeGrimoireStatus(owner.id, done.id, "deleted");
    const band = await testData(other).quest("Band");
    const gigs = await datesPassage(other, band.id, "Gigs");
    await addMember(other, band.id, owner);
    const today = await readGrimoireToday(owner.id, thesis.id);

    const { choices, defaultPassage } = await readPropheciesPassages(owner.id);

    expect(
      choices.map(({ grimoireName, name, id }) => ({ grimoireName, name, id })),
    ).toStrictEqual([
      { grimoireName: "Life", name: "Prophecies", id: life.id },
      { grimoireName: "Thesis", name: "Deadlines", id: deadlines.id },
      { grimoireName: "Thesis", name: "Talks", id: talks.id },
      { grimoireName: "Band", name: "Gigs", id: gigs.id },
    ]);
    expect(choices[1]?.today).toBe(today);
    expect(defaultPassage).toBe(life.id);
  });

  test("starts on the list of the user's newest date, ignoring other people's, and falls back to Life's Dates list", async () => {
    const owner = await testUser();
    const member = await testUser();
    const life = await lifeDates(member);
    const latest = await datesPassage(
      member,
      (await testData(member).quest("Trips")).id,
      "Flights",
    );
    const shared = await datesPassage(
      owner,
      (await testData(owner).quest("Band")).id,
      "Gigs",
    );
    await addMember(owner, shared.questId, member);
    await addDate(member, latest, "Fly to Lisbon");
    await addDate(owner, shared, "Open mic");

    expect((await readPropheciesPassages(member.id)).defaultPassage).toBe(
      latest.id,
    );

    await changeGrimoireStatus(member.id, latest.questId, "deleted");

    expect((await readPropheciesPassages(member.id)).defaultPassage).toBe(
      life.id,
    );
  });

  test("defaults to the original Life passage ahead of an older grimoire", async () => {
    const owner = await testUser();
    const older = await testData(owner).quest("Trips");
    await datesPassage(owner, older.id, "Flights");
    const life = await lifeDates(owner);

    await expect(
      savePassage(
        owner.id,
        life.questId,
        { name: "Dates", type: "date" },
        { listId: life.id },
      ),
    ).resolves.toMatchObject({ id: life.id });
    expect((await readPropheciesPassages(owner.id)).defaultPassage).toBe(
      life.id,
    );
  });

  test("without a Dates list there is nothing to offer", async () => {
    const owner = await testUser();
    await testData(owner).quest("Garden");

    await expect(readPropheciesPassages(owner.id)).resolves.toStrictEqual({
      choices: [],
      defaultPassage: undefined,
    });
  });

  test("a new date expires the menu's start for the user who added it", async () => {
    const owner = await testUser();
    await lifeDates(owner);
    const trips = await datesPassage(
      owner,
      (await testData(owner).quest("Trips")).id,
      "Flights",
    );

    await expect(
      writeExpiresRead(
        () => readPropheciesPassages(owner.id),
        () => addDate(owner, trips, "Fly to Lisbon"),
      ),
    ).resolves.toBe(true);
    expect((await readPropheciesPassages(owner.id)).defaultPassage).toBe(
      trips.id,
    );
  });
});
