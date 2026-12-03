import { expect } from "@playwright/test";
import { findUserByEmail } from "@/accounts/users-store.ts";
import { SESSION_COOKIE_NAME } from "@/auth/session-token.ts";
import { HOME_PATH } from "@/routes.ts";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { LINK_PAGE_COPY, LOGIN_COPY } from "@/ui/copy/login.ts";
import { test } from "../support/playwright/fixtures.ts";
import { named } from "../support/stable/named.ts";
import { click, fill, open } from "../support/stable/playwright.ts";
import { signInLinkIn, waitForEmailsTo } from "./outbox.ts";
import {
  continueSignIn,
  expectSignedInFor30Days,
  formStatus,
} from "./sign-in-pages.ts";

test.describe("account sign-up", () => {
  test("use_case_sign_up", { tag: "@product-outcome" }, async ({
    context,
    newAddress,
    page,
  }) => {
    await open(page, "/login");

    await fill(
      page.getByRole(...named("textbox", LOGIN_COPY.emailLabel)),
      newAddress,
    );
    await click(page.getByRole(...named("button", LOGIN_COPY.send)));
    await expect(formStatus(page)).toHaveText(LOGIN_COPY.checkEmail);
    const [email] = await waitForEmailsTo(newAddress, 1);
    await open(page, signInLinkIn(email));
    await expect(
      page.getByRole(...named("button", LINK_PAGE_COPY.continue)),
    ).toBeVisible();
    expect(await findUserByEmail(newAddress)).toBeUndefined();
    expect(
      (await context.cookies()).find(
        (cookie) => cookie.name === SESSION_COOKIE_NAME,
      ),
    ).toBeUndefined();
    await fill(
      page.getByRole(...named("textbox", ACCOUNT_COPY.nameLabel)),
      "Mabel",
    );
    await click(page.getByRole(...named("button", LINK_PAGE_COPY.continue)));
    await expect(page).toHaveURL(HOME_PATH);
    expect((await findUserByEmail(newAddress))?.role).toBe("user");
    expect((await findUserByEmail(newAddress))?.name).toBe("Mabel");
    await expectSignedInFor30Days(context);
  });

  test("use_case_sign_up_existing_email", { tag: "@product-outcome" }, async ({
    account,
    page,
    testData,
  }) => {
    const quest = await testData.quest();
    const before = await findUserByEmail(account.email);
    await open(page, "/signup");
    await fill(
      page.getByRole(...named("textbox", LOGIN_COPY.emailLabel)),
      account.email.toUpperCase(),
    );
    await click(page.getByRole(...named("button", LOGIN_COPY.send)));
    await expect(formStatus(page)).toHaveText(LOGIN_COPY.checkEmail);
    const [email] = await waitForEmailsTo(account.email, 1);
    await continueSignIn(page, signInLinkIn(email));
    await open(page, "/quests");
    await expect(page.getByRole(...named("link", quest.name))).toBeVisible();
    expect(await findUserByEmail(account.email)).toStrictEqual(before);
  });
});
