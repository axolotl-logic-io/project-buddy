import { describe, expect, test } from "vitest";
import { newToken } from "@/accounts/emailed-link.ts";
import { continueSignInAction } from "@/app/(stream)/(site)/login/link/actions.ts";
import { currentUser } from "@/auth/current-user.ts";
import { HOME_PATH } from "@/routes.ts";
import { testData } from "../../../support/test-database/data-test-kit.ts";
import { testUser } from "../../../support/test-database/user-test-kit.ts";
import { expectRedirect } from "../../test-database/navigation-test-kit.ts";
import { emailedLoginToken } from "../../test-database/sign-in-link-test-kit.ts";

describe("sign-in landing destination", () => {
  test.each([
    { name: "missing", fields: {} },
    { name: "an external URL", fields: { next: "https://example.test" } },
    { name: "a protocol-relative URL", fields: { next: "//example.test" } },
    { name: "a path with parent traversal", fields: { next: "/../account" } },
  ])("opens Home when the return destination is $name", async ({ fields }) => {
    const user = await testUser();
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      form.set(key, value);
    }
    form.set("token", await emailedLoginToken(user));
    await expectRedirect(() => continueSignInAction(form), HOME_PATH);

    expect((await currentUser())?.id).toBe(user.id);
  });

  test("preserves an explicit return to an authorized quest", async () => {
    const user = await testUser();
    const quest = await testData(user).quest();
    const destination = `/quests/${quest.id}`;
    const form = new FormData();
    form.set("token", await emailedLoginToken(user));
    form.set("next", destination);
    await expectRedirect(() => continueSignInAction(form), destination);

    expect((await currentUser())?.id).toBe(user.id);
  });

  test.each(["invalid", newToken()])(
    "an unrecognized sign-in token cannot open a return destination or create a session",
    async (token) => {
      const form = new FormData();
      form.set("token", token);
      form.set("next", "/quests");
      await expectRedirect(() => continueSignInAction(form), "/login/link", {
        token,
      });

      await expect(currentUser()).resolves.toBeUndefined();
    },
  );
});
