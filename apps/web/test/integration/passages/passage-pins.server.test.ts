// "use_case_pin_passages" in use-cases/grimoires.md, on the server: which of a
// quest's lists are pinned, in what order, for everyone in the quest. A
// quest's first list starts pinned, and any list made later or moved in
// starts unpinned. Pinning adds a list after the others; a move puts it
// just before another pinned list, or last. Only those in the quest can
// change its pins, and a change expires what its members read.

import { describe, expect, test } from "vitest";
import {
  pinPassageAction,
  placePinnedPassageAction,
} from "@/actions/passages/passage-pin-actions.ts";
import { readPassagePins } from "@/server/reads/passages/passage-pin-reads.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import {
  pinPassage,
  placePinnedPassage,
} from "@/server/writes/passages/passage-pin-store.ts";
import { savePassage } from "@/server/writes/passages/passage-store.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import type { Grimoire } from "@/shared/contracts/grimoires/grimoire.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import { pinRows } from "@/shared/domain/passages/passage-pin-layout.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { addMember } from "../../support/grimoires/grimoire-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";
import { twoUsers } from "../test-database/two-users-test-kit.ts";

// A new quest of the owner's, its Tasks and Ideas, and two lists made
// after them, Quotes and Dates.
async function grimoireOfFour(owner: User): Promise<{
  readonly quest: Grimoire;
  readonly tasks: Passage;
  readonly ideas: Passage;
  readonly quotes: Passage;
  readonly dates: Passage;
}> {
  const quest = await testData(owner).quest("Essay on third places");
  const quotes = await savePassage(owner.id, quest.id, {
    name: "Quotes",
    type: "plain",
  });
  const dates = await savePassage(owner.id, quest.id, {
    name: "Dates",
    type: "date",
  });
  const [tasks, ideas] = await readPassages(owner.id, quest.id);
  requireTestCondition(
    tasks !== undefined &&
      ideas !== undefined &&
      typeof quotes === "object" &&
      "id" in quotes &&
      typeof dates === "object" &&
      "id" in dates,
    "The quest has Tasks, Ideas, Quotes and Dates",
  );
  return { quest, tasks, ideas, quotes, dates };
}

// The names of the quest's pinned lists, in their pinned order.
async function pinnedNames(
  user: User,
  quest: Grimoire,
  passages: readonly Passage[],
): Promise<string[]> {
  const pins = await readPassagePins(user.id, quest.id);
  return pins.map(
    ({ id }) => passages.find((list) => list.id === id)?.name ?? "unknown",
  );
}

describe("use_case_pin_passages", () => {
  test("only Tasks starts pinned, and other scrolls pin after it and can be unpinned", async () => {
    const owner = await testUser();
    const { quest, tasks, ideas, quotes, dates } = await grimoireOfFour(owner);
    const all = [tasks, ideas, quotes, dates];

    await expect(pinnedNames(owner, quest, all)).resolves.toStrictEqual([
      tasks.name,
    ]);

    await expect(pinPassage(owner.id, quest.id, dates.id, true)).resolves.toBe(
      "saved",
    );
    await expect(pinPassage(owner.id, quest.id, quotes.id, true)).resolves.toBe(
      "saved",
    );
    await expect(pinnedNames(owner, quest, all)).resolves.toStrictEqual([
      tasks.name,
      dates.name,
      quotes.name,
    ]);

    await expect(pinPassage(owner.id, quest.id, dates.id, true)).resolves.toBe(
      "unchanged",
    );
    await expect(pinPassage(owner.id, quest.id, tasks.id, false)).resolves.toBe(
      "saved",
    );
    await expect(pinPassage(owner.id, quest.id, ideas.id, false)).resolves.toBe(
      "unchanged",
    );
    await expect(pinnedNames(owner, quest, all)).resolves.toStrictEqual([
      dates.name,
      quotes.name,
    ]);

    await expect(pinPassage(owner.id, quest.id, tasks.id, true)).resolves.toBe(
      "saved",
    );
    await expect(pinnedNames(owner, quest, all)).resolves.toStrictEqual([
      dates.name,
      quotes.name,
      tasks.name,
    ]);
  });

  test("moves a pinned list before another, or last", async () => {
    const owner = await testUser();
    const { quest, tasks, ideas, quotes, dates } = await grimoireOfFour(owner);
    const all = [tasks, ideas, quotes, dates];
    // Each pin goes after the one before it.
    await pinPassage(owner.id, quest.id, ideas.id, true);
    await pinPassage(owner.id, quest.id, quotes.id, true);
    await pinPassage(owner.id, quest.id, dates.id, true);

    await expect(
      placePinnedPassage(owner.id, quest.id, {
        listId: dates.id,
        target: ideas.id,
      }),
    ).resolves.toBe("saved");
    await expect(pinnedNames(owner, quest, all)).resolves.toStrictEqual([
      tasks.name,
      dates.name,
      ideas.name,
      quotes.name,
    ]);

    await expect(
      placePinnedPassage(owner.id, quest.id, {
        listId: tasks.id,
        target: undefined,
      }),
    ).resolves.toBe("saved");
    await expect(pinnedNames(owner, quest, all)).resolves.toStrictEqual([
      dates.name,
      ideas.name,
      quotes.name,
      tasks.name,
    ]);
  });

  test("shares row changes even when the pinned order stays the same", async () => {
    const owner = await testUser();
    const member = await testUser();
    const { quest, tasks, ideas, quotes } = await grimoireOfFour(owner);
    await addMember(owner, quest.id, member);
    await pinPassage(owner.id, quest.id, ideas.id, true);
    await pinPassage(owner.id, quest.id, quotes.id, true);

    await expect(
      writeExpiresRead(
        () => readPassagePins(owner.id, quest.id),
        () =>
          placePinnedPassage(member.id, quest.id, {
            listId: quotes.id,
            target: ideas.id,
            edge: "right",
          }),
      ),
    ).resolves.toBe(true);
    expect(pinRows(await readPassagePins(owner.id, quest.id))).toStrictEqual([
      [tasks.id],
      [ideas.id, quotes.id],
    ]);

    await pinPassage(member.id, quest.id, ideas.id, false);

    expect(pinRows(await readPassagePins(owner.id, quest.id))).toStrictEqual([
      [tasks.id],
      [quotes.id],
    ]);
  });

  test("won't move a list that isn't pinned, or before one that isn't", async () => {
    const owner = await testUser();
    const { quest, tasks, ideas, quotes, dates } = await grimoireOfFour(owner);
    const all = [tasks, ideas, quotes, dates];
    await pinPassage(owner.id, quest.id, quotes.id, true);

    await expect(
      placePinnedPassage(owner.id, quest.id, {
        listId: ideas.id,
        target: tasks.id,
      }),
    ).resolves.toBe("missing");
    await expect(
      placePinnedPassage(owner.id, quest.id, {
        listId: quotes.id,
        target: dates.id,
      }),
    ).resolves.toBe("missing");
    await expect(pinnedNames(owner, quest, all)).resolves.toStrictEqual([
      tasks.name,
      quotes.name,
    ]);
  });

  test("a list moved in from another quest arrives unpinned", async () => {
    const owner = await testUser();
    const { quest, tasks, ideas, quotes, dates } = await grimoireOfFour(owner);
    const other = await testData(owner).quest("Field notes");
    await pinPassage(owner.id, quest.id, quotes.id, true);

    const moved = await savePassage(
      owner.id,
      quest.id,
      { name: quotes.name, type: "plain" },
      { listId: quotes.id, destination: other.id },
    );

    requireTestCondition(typeof moved === "object", "Quotes moved");

    await expect(
      pinnedNames(owner, quest, [tasks, ideas, dates]),
    ).resolves.toStrictEqual([tasks.name]);

    const otherPins = await readPassagePins(owner.id, other.id);

    expect(otherPins.map(({ id }) => id)).not.toContain(quotes.id);
  });

  test("a member's pins are the quest's, and expire what its owner reads", async () => {
    const owner = await testUser();
    const member = await testUser();
    const { quest, tasks, ideas, quotes, dates } = await grimoireOfFour(owner);
    await addMember(owner, quest.id, member);

    await expect(
      writeExpiresRead(
        () => readPassagePins(owner.id, quest.id),
        () => pinPassage(member.id, quest.id, ideas.id, true),
      ),
    ).resolves.toBe(true);
    await expect(
      pinnedNames(owner, quest, [tasks, ideas, quotes, dates]),
    ).resolves.toStrictEqual([tasks.name, ideas.name]);
    await expect(
      writeExpiresRead(
        () => readPassagePins(member.id, quest.id),
        () =>
          placePinnedPassage(owner.id, quest.id, {
            listId: ideas.id,
            target: tasks.id,
          }),
      ),
    ).resolves.toBe(true);
    await expect(
      pinnedNames(member, quest, [tasks, ideas, quotes, dates]),
    ).resolves.toStrictEqual([ideas.name, tasks.name]);
  });

  test("another user can neither read nor change a quest's pins", async () => {
    const { her, other, otherData } = await twoUsers();
    const foreign = await otherData.quest();
    const [tasks, ideas] = await readPassages(other.id, foreign.id);
    requireTestCondition(
      tasks !== undefined && ideas !== undefined,
      "A new quest has Tasks and Ideas",
    );

    await expect(readPassagePins(her.id, foreign.id)).resolves.toStrictEqual(
      [],
    );
    await expect(
      pinPassageAction(foreign.id, ideas.id, true),
    ).resolves.toStrictEqual({ ok: false, message: PASSAGES_COPY.unavailable });
    await expect(
      placePinnedPassageAction(foreign.id, tasks.id, undefined),
    ).resolves.toStrictEqual({ ok: false, message: PASSAGES_COPY.unavailable });
    await expect(readPassagePins(other.id, foreign.id)).resolves.toStrictEqual([
      { id: tasks.id, row: null },
    ]);
  });

  test("the actions refuse ids that aren't ids", async () => {
    const { herData } = await twoUsers();
    const quest = await herData.quest();

    await expect(
      pinPassageAction(quest.id, "not-a-list", true),
    ).resolves.toStrictEqual({ ok: false, message: PASSAGES_COPY.unavailable });
    await expect(
      placePinnedPassageAction("not-a-quest", "not-a-list", undefined),
    ).resolves.toStrictEqual({ ok: false, message: PASSAGES_COPY.unavailable });
  });
});
