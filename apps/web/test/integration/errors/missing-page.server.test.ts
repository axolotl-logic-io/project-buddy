// "use_case_open_missing_page" in use-cases/access.md: opening a missing
// quest leaves the user's quests intact.

import { describe, expect, test } from "vitest";
import { listGrimoires } from "@/server/writes/grimoires/store.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { grimoireShowsNotFound } from "../grimoires/missing-grimoire-test-kit.tsx";
import { signIn } from "../test-database/session-test-kit.ts";

describe("missing pages", () => {
  test("use_case_open_missing_page", async () => {
    const user = await testUser();
    const quest = await testData(user).quest();
    await signIn(user);

    await expect(grimoireShowsNotFound(crypto.randomUUID())).resolves.toBe(
      true,
    );

    await expect(listGrimoires(user.id)).resolves.toStrictEqual([quest]);
  });
});
