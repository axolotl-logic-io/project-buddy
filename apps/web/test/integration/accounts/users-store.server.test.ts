// The user store against the test database: which rows its reads find, and
// what ending every session leaves. users-store.test.ts reads rows as
// users.

import { describe, expect, test } from "vitest";
import { readSessionUser } from "@/server/reads/accounts/session-user-reads.ts";
import { readSignInLinkUser } from "@/server/reads/accounts/sign-in-link-reads.ts";
import {
  endEverySession,
  findUserByEmail,
} from "@/server/writes/accounts/users-store.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { emailedLoginToken } from "../test-database/sign-in-link-test-kit.ts";

describe("users store", () => {
  test("an account is found by its address in any case, with spaces around", async () => {
    const user = await testUser();

    expect((await findUserByEmail(` ${user.email.toUpperCase()}\n`))?.id).toBe(
      user.id,
    );
  });

  test("endEverySession ends the user's sessions and sign-in links, and no one else's", async () => {
    const [user, other] = [await testUser(), await testUser()];
    const token = await emailedLoginToken(user);
    const otherToken = await emailedLoginToken(other);

    await endEverySession(user.id);

    await expect(
      readSessionUser(user.id, user.sessionEpoch),
    ).resolves.toBeUndefined();
    await expect(
      readSignInLinkUser(token, new Date()),
    ).resolves.toBeUndefined();
    expect((await readSessionUser(other.id, other.sessionEpoch))?.id).toBe(
      other.id,
    );
    expect((await readSignInLinkUser(otherToken, new Date()))?.id).toBe(
      other.id,
    );
  });
});
