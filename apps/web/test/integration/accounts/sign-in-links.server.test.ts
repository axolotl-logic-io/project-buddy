// A sign-in link's lifetime, against the test database: the link
// requestSignInLink saves and emails reads as its user for 30 minutes, and
// then as nothing.

import { describe, expect, test } from "vitest";
import { readSignInLinkUser } from "@/server/reads/accounts/sign-in-link-reads.ts";
import { SIGN_IN_LINK_LIFETIME_MINUTES } from "@/server/writes/accounts/sign-in-links.ts";
import { testDatabaseTime } from "../../support/test-database/clock-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { emailedLoginToken } from "../test-database/sign-in-link-test-kit.ts";

const MS_PER_MINUTE = 60_000;

describe("sign in links", () => {
  test("a sign-in link signs its user in for 30 minutes, and then not", async () => {
    const user = await testUser();
    const sentAt = await testDatabaseTime();
    const token = await emailedLoginToken(user, () => sentAt);
    const expiry =
      sentAt.getTime() + SIGN_IN_LINK_LIFETIME_MINUTES * MS_PER_MINUTE;

    expect((await readSignInLinkUser(token, new Date(expiry - 1)))?.id).toBe(
      user.id,
    );
    await expect(
      readSignInLinkUser(token, new Date(expiry)),
    ).resolves.toBeUndefined();
  });
});
