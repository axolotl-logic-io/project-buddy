import { describe, expect, test } from "vitest";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import { readStreakTaskPassages } from "@/server/reads/streaks/streak-add-store.ts";
import { readStreakGrimoires } from "@/server/reads/streaks/streak-reads.ts";
import { readExperience } from "@/server/writes/experience/experience-store.ts";
import {
  changeGrimoireStatus,
  ensureLife,
  listGrimoires,
} from "@/server/writes/grimoires/store.ts";
import { savePassage } from "@/server/writes/passages/passage-store.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import type { GrimoireId } from "@/shared/domain/ids.ts";
import type { PassageId } from "@/shared/domain/passages/passage.ts";
import { addMember } from "../../support/grimoires/grimoire-members-test-kit.ts";
import { matching } from "../../support/matchers.mts";
import { requireTestCondition } from "../../support/test-condition.ts";
import {
  testData,
  writeAndReadPassage,
} from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

interface Destination {
  readonly questId: GrimoireId;
  readonly id: PassageId;
}

async function newGrimoirePassages(owner: User): Promise<{
  readonly tasks: Destination;
  readonly ideas: Destination;
}> {
  const quest = await testData(owner).quest("Garden");
  const [tasks, ideas] = await readPassages(owner.id, quest.id);
  requireTestCondition(
    tasks !== undefined && ideas !== undefined,
    "Garden has no starting lists",
  );
  return {
    tasks: { id: tasks.id, questId: quest.id },
    ideas: { id: ideas.id, questId: quest.id },
  };
}

function addMonthly(
  actor: User,
  list: Destination,
  text: string,
): ReturnType<typeof writeAndReadPassage> {
  return writeAndReadPassage(actor.id, list.questId, list.id, {
    kind: "add",
    cadence: "monthly",
    text,
  });
}

describe("use_case_home_add_recurring_task", () => {
  test("the first recurring task expires another member's Home streak read", async () => {
    const owner = await testUser();
    const member = await testUser();
    const { tasks } = await newGrimoirePassages(owner);
    await addMember(owner, tasks.questId, member);

    await expect(
      writeExpiresRead(
        () => readStreakGrimoires(owner.id),
        () => addMonthly(member, tasks, "Prune the roses"),
      ),
    ).resolves.toBe(true);

    const [streak] = await readStreakGrimoires(owner.id);

    expect(streak?.tasks).toStrictEqual([
      matching.objectContaining({
        text: "Prune the roses",
        cadence: "monthly",
        done: false,
      }),
    ]);
  });

  test("an add at the end records the cadence, experience and Undo in one list change", async () => {
    const owner = await testUser();
    const { tasks } = await newGrimoirePassages(owner);
    const before = await writeAndReadPassage(
      owner.id,
      tasks.questId,
      tasks.id,
      {
        kind: "add",
        text: "Buy gloves",
      },
    );
    const experience = await readExperience(owner.id);

    const added = await addMonthly(owner, tasks, "  Prune the roses  ");
    const version = added.list?.version;
    requireTestCondition(
      version !== undefined && before.list !== undefined,
      "The list changes did not save",
    );

    expect(version).toBe(before.list.version + 1);
    expect(
      added.list?.spells.map(({ text, recurring, cadence }) => ({
        text,
        recurring,
        cadence,
      })),
    ).toStrictEqual([
      { text: "Buy gloves", recurring: false, cadence: "daily" },
      { text: "Prune the roses", recurring: true, cadence: "monthly" },
    ]);
    expect((await readExperience(owner.id)).experience).toBe(
      experience.experience + 1,
    );

    const undone = await writeAndReadPassage(
      owner.id,
      tasks.questId,
      tasks.id,
      {
        kind: "undo",
        version,
      },
    );

    expect(undone.list?.spells.map(({ text }) => text)).toStrictEqual([
      "Buy gloves",
    ]);
  });

  test("adding a recurring task to a plain list is refused", async () => {
    const owner = await testUser();
    const { ideas } = await newGrimoirePassages(owner);

    await expect(
      addMonthly(owner, ideas, "Prune the roses"),
    ).resolves.toStrictEqual({ result: "missing" });
  });

  test("adding a recurring task to a deleted quest is refused", async () => {
    const owner = await testUser();
    const { tasks } = await newGrimoirePassages(owner);
    await changeGrimoireStatus(owner.id, tasks.questId, "deleted");

    await expect(
      addMonthly(owner, tasks, "Prune the roses"),
    ).resolves.toStrictEqual({ result: "missing" });
  });

  test("defaults to the previously named Spells passage in Life ahead of an older grimoire", async () => {
    const owner = await testUser();
    await newGrimoirePassages(owner);
    await ensureLife(owner.id);
    const life = (await listGrimoires(owner.id)).find((quest) => quest.life);
    requireTestCondition(life !== undefined, "No Life was made");
    const passages = await readPassages(owner.id, life.id);
    const tasks = passages.find(({ type }) => type === "task");
    requireTestCondition(tasks !== undefined, "Life has no Tasks passage");

    await expect(
      savePassage(
        owner.id,
        life.id,
        { name: "Spells", type: "task" },
        { listId: tasks.id },
      ),
    ).resolves.toMatchObject({ id: tasks.id });
    expect((await readStreakTaskPassages(owner.id)).defaults.daily).toBe(
      tasks.id,
    );
  });

  test("the default ignores other people's adds and falls back when the user's newest list is unavailable", async () => {
    const owner = await testUser();
    const member = await testUser();
    const first = (await newGrimoirePassages(member)).tasks;
    const latest = (await newGrimoirePassages(member)).tasks;
    const shared = (await newGrimoirePassages(owner)).tasks;
    await addMember(owner, shared.questId, member);
    await addMonthly(member, shared, "Pot the herbs");
    await addMonthly(member, latest, "Prune the roses");
    await addMonthly(owner, shared, "Check the trellis");

    expect((await readStreakTaskPassages(member.id)).defaults.monthly).toBe(
      latest.id,
    );

    await changeGrimoireStatus(member.id, latest.questId, "deleted");

    expect((await readStreakTaskPassages(member.id)).defaults.monthly).toBe(
      first.id,
    );
  });
});
