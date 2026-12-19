// The quest store against the test database: her quest is found by
// its id in any case, and another user's reads as not found.

import { describe, expect, test } from "vitest";
import { getGrimoire } from "@/server/reads/grimoires/grimoire-reads.ts";
import { twoUsers } from "../test-database/two-users-test-kit.ts";

describe("the quest store, in the test database", () => {
  test("her quest is found by its id in capitals", async () => {
    const { her, herData } = await twoUsers();
    const quest = await herData.quest("Low-poly fox");

    await expect(
      getGrimoire(her.id, quest.id.toUpperCase()),
    ).resolves.toStrictEqual(quest);
  });

  test("another user's quest reads as not found", async () => {
    const { her, otherData } = await twoUsers();
    const theirs = await otherData.quest("Low-poly fox");

    await expect(getGrimoire(her.id, theirs.id)).resolves.toBeUndefined();
  });
});
