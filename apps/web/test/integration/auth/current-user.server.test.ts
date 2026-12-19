import { describe, expect, test } from "vitest";
import { currentUser, requireUser } from "@/server/auth/current-user.ts";
import { endEverySession } from "@/server/writes/accounts/users-store.ts";
import { SIGN_IN_PATH } from "@/shared/domain/routes.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { expectRedirect } from "../test-database/navigation-test-kit.ts";
import { signIn } from "../test-database/session-test-kit.ts";

describe("currentUser", () => {
  test("is the user the session names, until they sign out everywhere", async () => {
    const user = await testUser();
    await signIn(user);

    expect((await requireUser()).id).toBe(user.id);

    await endEverySession(user.id);

    await expect(currentUser()).resolves.toBeUndefined();
    await expect(
      expectRedirect(() => requireUser(), SIGN_IN_PATH),
    ).resolves.toBeUndefined();
  });
});
