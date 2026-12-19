// "use_case_tally_passages" in use-cases/passages.md: Increment adds to a
// tally's today, a day's total can be set on the last seven days, amounts
// keep every digit, and only the quest's people can read or change them.

import { describe, expect, test } from "vitest";
import { readGrimoireTallies } from "@/server/reads/tallies/tally-reads.ts";
import { readExperience } from "@/server/writes/experience/experience-store.ts";
import { savePassage } from "@/server/writes/passages/passage-store.ts";
import { writePassageContents } from "@/server/writes/passages/spell-store.ts";
import {
  incrementTally,
  setTallyDay,
} from "@/server/writes/tallies/tally-store.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import type { Grimoire } from "@/shared/contracts/grimoires/grimoire.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import { addDays } from "@/shared/domain/streaks/streaks.ts";
import { TALLY_DAYS, type Tally } from "@/shared/domain/tallies/tally.ts";
import {
  addInvitee,
  addMember,
  addRemovedMember,
} from "../../support/grimoires/grimoire-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";

interface Writing {
  readonly owner: User;
  readonly quest: Grimoire;
  readonly list: Passage;
  readonly words: Tally;
}

// The owner's quest with a tally list counting words written.
async function writing(): Promise<Writing> {
  const owner = await testUser();
  const quest = await testData(owner).quest("Novel");
  const list = await savePassage(owner.id, quest.id, {
    name: "Counts",
    type: "tally",
  });
  if (typeof list !== "object" || !("id" in list)) {
    throw new Error("The tally list was not saved");
  }
  await writePassageContents(owner.id, quest.id, list.id, {
    kind: "add",
    text: "Words written",
  });
  const [words] =
    (await readGrimoireTallies(owner.id, quest.id))?.tallies ?? [];
  if (words === undefined) {
    throw new Error("The tally was not saved");
  }
  return { owner, quest, list, words };
}

async function tallyOf(
  user: User,
  quest: Grimoire,
): Promise<Tally | undefined> {
  return (await readGrimoireTallies(user.id, quest.id))?.tallies[0];
}

describe("use_case_tally_passages", () => {
  test("adds to today's total on Increment and sums every day for the overall total", async () => {
    const { owner, quest, words } = await writing();
    const experience = await readExperience(owner.id);
    const read = await readGrimoireTallies(owner.id, quest.id);
    const today = read?.today ?? "";

    expect(read).toMatchObject({
      quest: { id: quest.id, name: "Novel" },
      tallies: [{ id: words.id, text: "Words written", days: [], sum: "0" }],
    });

    await expect(
      incrementTally(owner.id, quest.id, { id: words.id, amount: "500" }),
    ).resolves.toBe("saved");
    await expect(
      incrementTally(owner.id, quest.id, {
        id: words.id,
        amount: "250.25",
      }),
    ).resolves.toBe("saved");
    await expect(
      setTallyDay(owner.id, quest.id, {
        id: words.id,
        date: addDays(today, -2),
        total: "-0.5",
      }),
    ).resolves.toBe("saved");

    const tally = await tallyOf(owner, quest);

    expect(tally?.days).toStrictEqual([
      { date: addDays(today, -2), total: "-0.500000" },
      { date: today, total: "750.250000" },
    ]);
    expect(tally?.sum).toBe("749.750000");
    // Changing a tally earns nothing.
    await expect(readExperience(owner.id)).resolves.toStrictEqual(experience);

    // Edit today replaces today's total.
    await setTallyDay(owner.id, quest.id, {
      id: words.id,
      date: today,
      total: "123456789012.123456",
    });

    expect((await tallyOf(owner, quest))?.days.at(-1)?.total).toBe(
      "123456789012.123456",
    );
  });

  test("only the last seven days change, and a day's total stays below a trillion", async () => {
    const { owner, quest, words } = await writing();
    const today = (await readGrimoireTallies(owner.id, quest.id))?.today ?? "";
    function set(date: string, total: string): ReturnType<typeof setTallyDay> {
      return setTallyDay(owner.id, quest.id, { id: words.id, date, total });
    }

    await expect(set(addDays(today, 1), "1")).resolves.toBe("out-of-range");
    await expect(set(addDays(today, -TALLY_DAYS), "1")).resolves.toBe(
      "out-of-range",
    );
    await expect(set(addDays(today, 1 - TALLY_DAYS), "1")).resolves.toBe(
      "saved",
    );

    await expect(set(today, "999999999999")).resolves.toBe("saved");
    await expect(
      incrementTally(owner.id, quest.id, { id: words.id, amount: "1" }),
    ).resolves.toBe("too-large");
    expect((await tallyOf(owner, quest))?.days.at(-1)?.total).toBe(
      "999999999999.000000",
    );
    await expect(
      incrementTally(owner.id, quest.id, {
        id: words.id,
        amount: "-999999999999",
      }),
    ).resolves.toBe("saved");
    expect((await tallyOf(owner, quest))?.days.at(-1)?.total).toBe("0.000000");
  });

  test("a removed tally restored by Undo has its counts again", async () => {
    const { owner, quest, list, words } = await writing();
    await incrementTally(owner.id, quest.id, { id: words.id, amount: "3" });
    const removed = await writePassageContents(owner.id, quest.id, list.id, {
      kind: "remove",
      id: words.id,
    });
    requireTestCondition(
      removed.result === "saved",
      "The tally was not removed",
    );
    const { version } = removed;

    expect(
      (await readGrimoireTallies(owner.id, quest.id))?.tallies,
    ).toStrictEqual([]);
    await expect(
      incrementTally(owner.id, quest.id, { id: words.id, amount: "1" }),
    ).resolves.toBe("missing");

    await writePassageContents(owner.id, quest.id, list.id, {
      kind: "undo",
      version,
    });

    expect((await tallyOf(owner, quest))?.sum).toBe("3.000000");
  });

  test("the quest's people share its tallies, and no one else can read or change them", async () => {
    const { owner, quest, words } = await writing();
    const [member, pending, removed, stranger] = await Promise.all([
      testUser(),
      testUser(),
      testUser(),
      testUser(),
    ]);
    await addMember(owner, quest.id, member);
    await addInvitee(owner, quest.id, pending);
    await addRemovedMember(owner, quest.id, removed);
    const today = (await readGrimoireTallies(owner.id, quest.id))?.today ?? "";

    await expect(
      incrementTally(member.id, quest.id, { id: words.id, amount: "2" }),
    ).resolves.toBe("saved");
    expect((await tallyOf(member, quest))?.days).toStrictEqual([
      { date: today, total: "2.000000" },
    ]);

    const outsiders = [pending, removed, stranger];
    const tried = await Promise.all(
      outsiders.map(async ({ id }) => [
        await readGrimoireTallies(id, quest.id),
        await incrementTally(id, quest.id, { id: words.id, amount: "1" }),
        await setTallyDay(id, quest.id, {
          id: words.id,
          date: today,
          total: "9",
        }),
      ]),
    );

    expect(tried).toStrictEqual(
      outsiders.map(() => [undefined, "missing", "missing"]),
    );
    expect((await tallyOf(owner, quest))?.sum).toBe("2.000000");
  });

  test("a tally can't be changed through another grimoire or passage kind", async () => {
    const { owner, words } = await writing();
    const other = await testData(owner).quest("Other");

    await expect(
      incrementTally(owner.id, other.id, { id: words.id, amount: "1" }),
    ).resolves.toBe("missing");

    // The starting task list's tasks aren't tallies.
    const tasks = await readGrimoireTallies(owner.id, other.id);

    expect(tasks?.tallies).toStrictEqual([]);
  });
});
