// "use_case_pin_lists" in use-cases/quests.md, on the server: which of a
// quest's lists are pinned, in what order, for everyone in the quest. A
// quest's first list starts pinned, and any list made later or moved in
// starts unpinned. Pinning adds a list after the others; a move puts it
// just before another pinned list, or last. Only those in the quest can
// change its pins, and a change expires what its members read.

import { describe, expect, test } from "vitest";
import type { User } from "@/accounts/users-store.ts";
import {
  pinListAction,
  placePinnedListAction,
} from "@/lists/list-pin-actions.ts";
import { pinRows } from "@/lists/list-pin-layout.ts";
import {
  pinList,
  placePinnedList,
  readListPins,
} from "@/lists/list-pin-store.ts";
import { type List, readLists, saveList } from "@/lists/list-store.ts";
import type { Quest } from "@/quests/store.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { addMember } from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";
import { twoUsers } from "../test-database/two-users-test-kit.ts";

// A new quest of the owner's, its Tasks and Ideas, and two lists made
// after them, Quotes and Dates.
async function questOfFour(owner: User): Promise<{
  readonly quest: Quest;
  readonly tasks: List;
  readonly ideas: List;
  readonly quotes: List;
  readonly dates: List;
}> {
  const quest = await testData(owner).quest("Essay on third places");
  const quotes = await saveList(owner.id, quest.id, {
    name: "Quotes",
    type: "plain",
  });
  const dates = await saveList(owner.id, quest.id, {
    name: "Dates",
    type: "date",
  });
  const [tasks, ideas] = await readLists(owner.id, quest.id);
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
  quest: Quest,
  lists: readonly List[],
): Promise<string[]> {
  const pins = await readListPins(user.id, quest.id);
  return pins.map(
    ({ id }) => lists.find((list) => list.id === id)?.name ?? "unknown",
  );
}

describe("use_case_pin_lists", () => {
  test("a quest's first list starts pinned, and lists made later start unpinned", async () => {
    const owner = await testUser();
    const { quest, tasks, ideas, quotes, dates } = await questOfFour(owner);

    await expect(
      pinnedNames(owner, quest, [tasks, ideas, quotes, dates]),
    ).resolves.toStrictEqual([tasks.name]);
  });

  test("pins a list after the others, and unpins it", async () => {
    const owner = await testUser();
    const { quest, tasks, ideas, quotes, dates } = await questOfFour(owner);
    const all = [tasks, ideas, quotes, dates];

    await expect(pinList(owner.id, quest.id, dates.id, true)).resolves.toBe(
      "saved",
    );
    await expect(pinList(owner.id, quest.id, quotes.id, true)).resolves.toBe(
      "saved",
    );
    await expect(pinnedNames(owner, quest, all)).resolves.toStrictEqual([
      tasks.name,
      dates.name,
      quotes.name,
    ]);

    await expect(pinList(owner.id, quest.id, dates.id, true)).resolves.toBe(
      "unchanged",
    );
    await expect(pinList(owner.id, quest.id, tasks.id, false)).resolves.toBe(
      "saved",
    );
    await expect(pinList(owner.id, quest.id, ideas.id, false)).resolves.toBe(
      "unchanged",
    );
    await expect(pinnedNames(owner, quest, all)).resolves.toStrictEqual([
      dates.name,
      quotes.name,
    ]);

    await expect(pinList(owner.id, quest.id, tasks.id, true)).resolves.toBe(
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
    const { quest, tasks, ideas, quotes, dates } = await questOfFour(owner);
    const all = [tasks, ideas, quotes, dates];
    // Each pin goes after the one before it.
    await pinList(owner.id, quest.id, ideas.id, true);
    await pinList(owner.id, quest.id, quotes.id, true);
    await pinList(owner.id, quest.id, dates.id, true);

    await expect(
      placePinnedList(owner.id, quest.id, {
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
      placePinnedList(owner.id, quest.id, {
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
    const { quest, tasks, ideas, quotes } = await questOfFour(owner);
    await addMember(owner, quest.id, member);
    await pinList(owner.id, quest.id, ideas.id, true);
    await pinList(owner.id, quest.id, quotes.id, true);

    await expect(
      writeExpiresRead(
        () => readListPins(owner.id, quest.id),
        () =>
          placePinnedList(member.id, quest.id, {
            listId: quotes.id,
            target: ideas.id,
            edge: "right",
          }),
      ),
    ).resolves.toBe(true);
    expect(pinRows(await readListPins(owner.id, quest.id))).toStrictEqual([
      [tasks.id],
      [ideas.id, quotes.id],
    ]);

    await pinList(member.id, quest.id, ideas.id, false);

    expect(pinRows(await readListPins(owner.id, quest.id))).toStrictEqual([
      [tasks.id],
      [quotes.id],
    ]);
  });

  test("won't move a list that isn't pinned, or before one that isn't", async () => {
    const owner = await testUser();
    const { quest, tasks, ideas, quotes, dates } = await questOfFour(owner);
    const all = [tasks, ideas, quotes, dates];
    await pinList(owner.id, quest.id, quotes.id, true);

    await expect(
      placePinnedList(owner.id, quest.id, {
        listId: ideas.id,
        target: tasks.id,
      }),
    ).resolves.toBe("missing");
    await expect(
      placePinnedList(owner.id, quest.id, {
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
    const { quest, tasks, ideas, quotes, dates } = await questOfFour(owner);
    const other = await testData(owner).quest("Field notes");
    await pinList(owner.id, quest.id, quotes.id, true);

    const moved = await saveList(
      owner.id,
      quest.id,
      { name: quotes.name, type: "plain" },
      { listId: quotes.id, destination: other.id },
    );

    requireTestCondition(typeof moved === "object", "Quotes moved");

    await expect(
      pinnedNames(owner, quest, [tasks, ideas, dates]),
    ).resolves.toStrictEqual([tasks.name]);

    const otherPins = await readListPins(owner.id, other.id);

    expect(otherPins.map(({ id }) => id)).not.toContain(quotes.id);
  });

  test("a member's pins are the quest's, and expire what its owner reads", async () => {
    const owner = await testUser();
    const member = await testUser();
    const { quest, tasks, ideas, quotes, dates } = await questOfFour(owner);
    await addMember(owner, quest.id, member);

    await expect(
      writeExpiresRead(
        () => readListPins(owner.id, quest.id),
        () => pinList(member.id, quest.id, ideas.id, true),
      ),
    ).resolves.toBe(true);
    await expect(
      pinnedNames(owner, quest, [tasks, ideas, quotes, dates]),
    ).resolves.toStrictEqual([tasks.name, ideas.name]);
    await expect(
      writeExpiresRead(
        () => readListPins(member.id, quest.id),
        () =>
          placePinnedList(owner.id, quest.id, {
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
    const [tasks, ideas] = await readLists(other.id, foreign.id);
    requireTestCondition(
      tasks !== undefined && ideas !== undefined,
      "A new quest has Tasks and Ideas",
    );

    await expect(readListPins(her.id, foreign.id)).resolves.toStrictEqual([]);
    await expect(
      pinListAction(foreign.id, ideas.id, true),
    ).resolves.toStrictEqual({ ok: false, message: LISTS_COPY.unavailable });
    await expect(
      placePinnedListAction(foreign.id, tasks.id, undefined),
    ).resolves.toStrictEqual({ ok: false, message: LISTS_COPY.unavailable });
    await expect(readListPins(other.id, foreign.id)).resolves.toStrictEqual([
      { id: tasks.id, row: null },
    ]);
  });

  test("the actions refuse ids that aren't ids", async () => {
    const { herData } = await twoUsers();
    const quest = await herData.quest();

    await expect(
      pinListAction(quest.id, "not-a-list", true),
    ).resolves.toStrictEqual({ ok: false, message: LISTS_COPY.unavailable });
    await expect(
      placePinnedListAction("not-a-quest", "not-a-list", undefined),
    ).resolves.toStrictEqual({ ok: false, message: LISTS_COPY.unavailable });
  });
});
