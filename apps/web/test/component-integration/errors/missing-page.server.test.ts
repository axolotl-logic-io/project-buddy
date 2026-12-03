// "use_case_open_missing_page" in use-cases/performances.md: opening a
// missing quest leaves the user's quests intact. The built site's missing
// rite response is covered in test/system/when-things-go-wrong.spec.ts.

import { describe, expect, test } from "vitest";
import { listQuests } from "@/quests/store.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { expectQuestNotFound } from "../quests/missing-quest-test-kit.tsx";
import { signIn } from "../test-database/session-test-kit.ts";

describe("missing pages", () => {
  test("use_case_open_missing_page", async () => {
    const user = await testUser();
    const quest = await testData(user).quest();
    await signIn(user);

    await expectQuestNotFound(crypto.randomUUID());

    await expect(listQuests(user.id)).resolves.toStrictEqual([quest]);
  });
});
