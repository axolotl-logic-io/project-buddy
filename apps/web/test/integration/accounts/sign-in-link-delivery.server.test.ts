import { eq } from "drizzle-orm";
import { describe, expect, test, vi } from "vitest";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { signInLinks } from "@/server/infrastructure/db/tables/users.ts";
import { endRateLimitWindowsFor } from "@/server/writes/accounts/rate-limits.ts";
import { requestSignInLink } from "@/server/writes/accounts/sign-in-links.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import { emailsTo, outboxEntriesTo } from "../../support/email/outbox-files.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { spyOnErrorLog } from "../errors/error-log-spy.ts";
import { afterTasksDone } from "../test-database/after-test-kit.ts";
import { deleteAccount } from "../test-database/two-users-test-kit.ts";

const afterLookup = vi.hoisted(() =>
  vi.fn<(user: User) => void | Promise<void>>(),
);
vi.mock(
  import("@/server/writes/accounts/users-store.ts"),
  async (importOriginal) => {
    const accounts = await importOriginal();
    return {
      ...accounts,
      findUserByEmail: async (email: string): Promise<User | undefined> => {
        const user = await accounts.findUserByEmail(email);
        if (user !== undefined) {
          await afterLookup(user);
        }
        return user;
      },
    };
  },
);

async function requestAndFinish(email: string): Promise<void> {
  const clientKey = `login-link-${crypto.randomUUID()}`;
  try {
    await requestSignInLink({
      email,
      requestHeaders: new Headers({
        origin: "http://localhost:3494",
        "x-forwarded-for": clientKey,
      }),
    });
    await afterTasksDone();
  } finally {
    await endRateLimitWindowsFor({ clientKey });
  }
}

describe("sign in link delivery", () => {
  test("after-response work skips the link when the account disappears after lookup", async () => {
    const user = await testUser();
    afterLookup.mockImplementationOnce(deleteAccount);
    const errorLog = spyOnErrorLog();
    try {
      await requestAndFinish(user.email);

      await expect(
        getDb()
          .select()
          .from(signInLinks)
          .where(eq(signInLinks.userId, user.id)),
      ).resolves.toStrictEqual([]);
      expect(errorLog).not.toHaveBeenCalled();
      await expect(outboxEntriesTo(user.email)).resolves.toMatchObject([
        { kind: "withheld" },
      ]);
    } finally {
      afterLookup.mockReset();
      errorLog.mockRestore();
    }
  });

  test("after-response work reports an unexpected storage failure without sending email", async () => {
    const user = await testUser();
    const transaction = vi.spyOn(getDb(), "transaction");
    afterLookup.mockImplementationOnce(() => {
      transaction.mockRejectedValueOnce(
        Object.assign(new Error("Connection refused"), {
          code: "ECONNREFUSED",
        }),
      );
    });
    const errorLog = spyOnErrorLog();
    try {
      await requestAndFinish(user.email);

      await expect(emailsTo(user.email)).resolves.toStrictEqual([]);
      expect(
        errorLog.mock.calls.map(([message]: readonly unknown[]) => message),
      ).toStrictEqual([
        "[app-error] database-unreachable in createSignInLink",
        "[email-error] retryable in send sign-in link",
      ]);
    } finally {
      afterLookup.mockReset();
      transaction.mockRestore();
      errorLog.mockRestore();
    }
  });
});
