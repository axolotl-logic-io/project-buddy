import { eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { continueSignInAction } from "@/actions/accounts/continue-sign-in.ts";
import { currentUser } from "@/server/auth/current-user.ts";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { signInLinks } from "@/server/infrastructure/db/tables/users.ts";
import { endRateLimitWindowsFor } from "@/server/writes/accounts/rate-limits.ts";
import { requestSignInLink } from "@/server/writes/accounts/sign-in-links.ts";
import { findUserByEmail } from "@/server/writes/accounts/users-store.ts";
import { HOME_PATH } from "@/shared/domain/routes.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { expectRedirect } from "../test-database/navigation-test-kit.ts";

import {
  emailLinkToken,
  emailSentTo,
} from "../test-database/sign-in-link-test-kit.ts";

const ADMIN_EMAIL = "me@modestprogress.com";
const CLIENT = "initial-admin-test";

describe("initial admin", () => {
  test("the initial admin must prove ownership by normal emailed-link confirmation before signing in", async () => {
    const admin = await findUserByEmail(ADMIN_EMAIL);
    requireTestCondition(
      admin !== undefined,
      "The initial admin was not created",
    );

    expect(admin.role).toBe("admin");
    await expect(currentUser()).resolves.toBeUndefined();

    try {
      const message = await emailSentTo(ADMIN_EMAIL, () =>
        requestSignInLink({
          email: ` ${ADMIN_EMAIL.toUpperCase()} `,
          requestHeaders: new Headers({
            origin: "http://localhost:3494",
            "x-forwarded-for": CLIENT,
          }),
        }),
      );
      const token = emailLinkToken(message);

      await expect(currentUser()).resolves.toBeUndefined();

      const data = new FormData();
      data.set("token", token);
      await expectRedirect(() => continueSignInAction(data), HOME_PATH);

      expect((await currentUser())?.id).toBe(admin.id);
      expect((await currentUser())?.role).toBe("admin");
    } finally {
      await getDb().delete(signInLinks).where(eq(signInLinks.userId, admin.id));
      await endRateLimitWindowsFor({ address: ADMIN_EMAIL });
      await endRateLimitWindowsFor({ clientKey: CLIENT });
    }
  });
});
