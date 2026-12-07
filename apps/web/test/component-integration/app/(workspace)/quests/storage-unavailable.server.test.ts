// "use_case_storage_unavailable" in use-cases/when-things-go-wrong.md, for
// the pages and the forms she uses while signed in: with the database
// unreachable, each fails with the database-unreachable case, which the
// error boundary shows as its fixed message (error.test.tsx, and
// @header/error.test.tsx for the empty header), and saves nothing. The
// sign-in form's part is test/component-integration/app/login/storage-unavailable.server.test.ts's.

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import QuestsPage from "@/app/(stream)/(site)/(workspace)/quests/(list)/page.tsx";
import { QuestContent } from "@/app/(stream)/(site)/(workspace)/quests/[questId]/(overview)/quest-page.tsx";
import { startQuestAction } from "@/app/(stream)/(site)/(workspace)/quests/actions.ts";
import { spyOnErrorLog } from "../../../errors/error-log-spy.ts";
import { signIn } from "../../../test-database/session-test-kit.ts";
import {
  restoreStorage,
  stubStorageDown,
  unstoredUser,
} from "../../../test-database/storage-down-test-kit.ts";

// The storage failure, as the error boundary reads it.
const UNREACHABLE = {
  errorCase: "database-unreachable",
  digest: "database-unreachable",
};

const user = unstoredUser();

describe("storage unavailability", () => {
  beforeAll(() => {
    stubStorageDown();
  });

  // Failures are logged; the tests read what each call did instead.
  beforeEach(() => {
    spyOnErrorLog();
  });

  afterAll(() => {
    restoreStorage();
  });

  describe("use_case_storage_unavailable", () => {
    test("her quests and a quest fail with the storage case", async () => {
      await signIn(user);

      await Promise.all([
        expect(
          QuestsPage({
            params: Promise.resolve({}),
            searchParams: Promise.resolve({}),
          }),
        ).rejects.toMatchObject(UNREACHABLE),
        expect(
          QuestContent({
            params: Promise.resolve({ questId: crypto.randomUUID() }),
            searchParams: Promise.resolve({}),
          }),
        ).rejects.toMatchObject(UNREACHABLE),
      ]);
    });

    test("starting a quest fails with the storage case", async () => {
      await signIn(user);

      await expect(
        startQuestAction({
          id: crypto.randomUUID(),
          name: `Unsaved quest ${crypto.randomUUID()}`,
          templateId: "starter",
          motivation: "To see it fail.",
        }),
      ).rejects.toMatchObject(UNREACHABLE);
    });
  });
});
