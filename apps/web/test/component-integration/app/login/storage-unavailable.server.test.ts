// "use_case_storage_unavailable" in use-cases/when-things-go-wrong.md, for
// the sign-in form: with the database unreachable, asking for a sign-in
// link answers with the database-unreachable case's message, which the form
// shows (link-request-form.test.tsx). The pages' part is
// test/component-integration/app/(workspace)/quests/storage-unavailable.server.test.ts's.

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { requestSignInLinkAction } from "@/app/(stream)/(site)/login/actions.ts";
import { userMessage } from "@/errors/app-error.ts";
import { spyOnErrorLog } from "../../errors/error-log-spy.ts";
import {
  restoreStorage,
  stubStorageDown,
} from "../../test-database/storage-down-test-kit.ts";

// The action reads the request's headers, for the link's address and the
// rate limit's client; this replaces the setup file's mock, so it keeps the
// session kit's cookies.
vi.mock(import("next/headers"), async (importOriginal) => {
  const { sessionCookies } = await import(
    "../../test-database/session-test-kit.ts"
  );
  return {
    ...(await importOriginal()),
    cookies: sessionCookies,
    headers: (): Promise<Headers> =>
      Promise.resolve(new Headers({ host: "localhost" })),
  };
});

describe("storage unavailability", () => {
  beforeAll(() => {
    stubStorageDown();
  });

  // Failures are logged; the test reads what the action answered instead.
  beforeEach(() => {
    spyOnErrorLog();
  });

  afterAll(() => {
    restoreStorage();
  });

  describe("use_case_storage_unavailable", () => {
    test("asking for a sign-in link answers with the storage message", async () => {
      const email = `storage-down-${crypto.randomUUID()}@example.test`;
      const form = new FormData();
      form.set("email", email);

      await expect(
        requestSignInLinkAction({ kind: "idle" }, form),
      ).resolves.toStrictEqual({
        kind: "error",
        message: userMessage("database-unreachable"),
        email,
      });
    });
  });
});
