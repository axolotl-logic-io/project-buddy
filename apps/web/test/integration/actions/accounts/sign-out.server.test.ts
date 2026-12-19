import { describe, expect, test } from "vitest";
import {
  signOutAction,
  signOutEverywhereAction,
} from "@/actions/accounts/settings.ts";
import { currentUser } from "@/server/auth/current-user.ts";
import { SESSION_COOKIE_NAME } from "@/server/auth/session-token.ts";
import { SIGN_IN_PATH } from "@/shared/domain/routes.ts";
import { requireTestCondition } from "../../../support/test-condition.ts";
import { testUser } from "../../../support/test-database/user-test-kit.ts";
import { expectRedirect } from "../../test-database/navigation-test-kit.ts";
import {
  lapsed,
  sessionCookies,
  signIn,
} from "../../test-database/session-test-kit.ts";

describe("sign out", () => {
  test("sign out deletes this session while another session remains usable", async () => {
    const user = await testUser();
    await signIn(user);
    const cookies = await sessionCookies();
    const otherSession = cookies.get(SESSION_COOKIE_NAME);

    expect(otherSession).toBeDefined();

    await expectRedirect(signOutAction, SIGN_IN_PATH);

    expect(cookies.get(SESSION_COOKIE_NAME)).toBeUndefined();
    await expect(currentUser()).resolves.toBeUndefined();

    requireTestCondition(otherSession !== undefined, "Missing session");
    cookies.set(otherSession);

    expect((await currentUser())?.id).toBe(user.id);
  });

  test("sign out everywhere invalidates old sessions only for the acting user", async () => {
    const [user, other] = await Promise.all([testUser(), testUser()]);
    const cookies = await sessionCookies();
    await signIn(other);
    const otherSession = cookies.get(SESSION_COOKIE_NAME);
    await signIn(user);
    const oldSession = cookies.get(SESSION_COOKIE_NAME);
    await expectRedirect(signOutEverywhereAction, SIGN_IN_PATH);

    expect(cookies.get(SESSION_COOKIE_NAME)).toBeUndefined();

    requireTestCondition(
      oldSession !== undefined && otherSession !== undefined,
      "Missing sessions",
    );
    cookies.set(oldSession);

    await expect(currentUser()).resolves.toBeUndefined();

    cookies.set(otherSession);

    expect((await currentUser())?.id).toBe(other.id);
  });

  test("sign out clears an expired session without needing a current user", async () => {
    const user = await testUser();
    await lapsed(user);
    const cookies = await sessionCookies();

    expect(cookies.get(SESSION_COOKIE_NAME)).toBeDefined();
    await expect(currentUser()).resolves.toBeUndefined();

    await expectRedirect(signOutAction, SIGN_IN_PATH);

    expect(cookies.get(SESSION_COOKIE_NAME)).toBeUndefined();
  });
});
