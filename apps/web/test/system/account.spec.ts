// use-cases/accounts.md: signing out of one browser or of every one, from
// Settings. Another browser is one from newDevice, which shares
// nothing with the test's. The Settings page has its own browser tests in
// test/integration/app/settings/.

import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/shared/contracts/accounts/user.ts";
import { HOME_PATH } from "@/shared/domain/routes.ts";
import { ACCOUNT_COPY } from "@/shared/presentation/copy/account.ts";
import { LINK_PAGE_COPY } from "@/shared/presentation/copy/login.ts";
import { APPEARANCE_PREFERENCE_PATH } from "@/shared/presentation/themes/theme-choice.ts";
import { type NewDevice, test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import { click, open, revisit } from "../support/stable/playwright.ts";
import { newSignInLink, signInByLink } from "./sign-in-pages.ts";

// A page in another browser, signed in as account, at address.
async function anotherBrowser(
  newDevice: NewDevice,
  account: User,
  address: string,
): Promise<Page> {
  const other = await (await newDevice()).newPage();
  await logIn(other, account, address);
  return other;
}

// Settings at its security section, where both sign-out actions are visible.
const SECURITY_PATH = "/settings#security";

// Opens Settings at its security section.
async function openSecurity(page: Page): Promise<void> {
  await open(page, SECURITY_PATH);
}

test.describe("account sessions", () => {
  test("use_case_sign_out", async ({ account, newDevice, page }) => {
    const link = await newSignInLink(page, account.email);
    await logIn(page, account, SECURITY_PATH);
    const other = await anotherBrowser(newDevice, account, "/library");

    await test.step("Sign out shows the sign-in page", async () => {
      await click(page.getByRole(...named("button", ACCOUNT_COPY.signOut)));

      // A native form redirect inherits the current section anchor.
      const signInUrl = new URL("/login", page.url());
      await expect(page).toHaveURL(
        (url: URL): boolean =>
          url.origin === signInUrl.origin &&
          url.pathname === signInUrl.pathname &&
          url.search === signInUrl.search,
      );
    });

    await test.step("every page in this browser shows the sign-in page", async () => {
      await open(page, "/library", { destinationUrl: "/login" });
      await expect(page).toHaveURL("/login");
      await open(page, "/settings", { destinationUrl: "/login" });
      await expect(page).toHaveURL("/login");
    });

    await test.step("her other browser stays signed in", async () => {
      await revisit(other, "reload");

      await expect(other).toHaveURL("/library");
    });

    await test.step("a link from the last 30 minutes still signs her in", async () => {
      await open(page, link);
      await click(page.getByRole(...named("button", LINK_PAGE_COPY.continue)));

      await expect(page).toHaveURL(HOME_PATH);
      await open(page, "/settings");
      await expect(page).toHaveURL("/settings");
    });
  });

  // The dialog Sign out everywhere opens, to confirm.
  function signOutEverywhereDialog(page: Page): Locator {
    return page.getByRole(
      ...named("alertdialog", ACCOUNT_COPY.signOutEverywhereTitle),
    );
  }

  // In Settings, presses Sign out everywhere, and checks the dialog
  // says what it does before she answers it with answer.
  async function answerSignOutEverywhere(
    page: Page,
    answer: string,
  ): Promise<void> {
    const dialog = signOutEverywhereDialog(page);
    const trigger = page.getByRole(
      ...named("button", ACCOUNT_COPY.signOutEverywhere),
    );
    await click(trigger);
    await expect(dialog).toHaveAccessibleDescription(
      ACCOUNT_COPY.signOutEverywhereDescription,
    );
    await click(dialog.getByRole(...named("button", answer)));
  }

  test("use_case_sign_out_everywhere", async ({
    account,
    newDevice,
    page,
    testData,
  }) => {
    const quest = await testData.quest();
    const link = await newSignInLink(page, account.email);
    await logIn(page, account, SECURITY_PATH);
    const other = await anotherBrowser(
      newDevice,
      account,
      `/grimoires/${quest.id}`,
    );

    await test.step("cancelling changes nothing", async () => {
      await answerSignOutEverywhere(page, ACCOUNT_COPY.stay);

      await expect(signOutEverywhereDialog(page)).toBeHidden();
      await revisit(page, "reload");
      await expect(page).toHaveURL(SECURITY_PATH);
      await openSecurity(page);
    });

    await test.step("once she confirms, this browser shows the sign-in page", async () => {
      await answerSignOutEverywhere(page, ACCOUNT_COPY.signOutEverywhere);

      await expect(page).toHaveURL("/login");
    });

    await test.step("the other browser shows the sign-in page at its next page", async () => {
      await open(other, "/library", { destinationUrl: "/login" });

      await expect(other).toHaveURL("/login");
    });

    await test.step("a link sent before no longer signs her in", async () => {
      await open(page, link);

      await expect(page.getByText(LINK_PAGE_COPY.expired)).toBeVisible();
      await expect(
        page.getByRole(...named("button", LINK_PAGE_COPY.continue)),
      ).toHaveCount(0);
    });

    await test.step("a new link signs her in as usual", async () => {
      await signInByLink(page, account.email);

      await open(page, "/settings");
      await expect(page).toHaveURL("/settings");
    });
  });

  test.describe("use_case_sign_out", () => {
    test("sign out submits without JavaScript and keeps the saved theme", {
      tag: "@webkit",
    }, async ({ account, newDevice }) => {
      const device = await newDevice({ javaScriptEnabled: false });
      const page = await device.newPage();
      await logIn(page, account, "/settings", { state: "server" });
      const { origin } = new URL(page.url());
      const preference = await device.request.put(
        `${origin}${APPEARANCE_PREFERENCE_PATH}`,
        { headers: { origin }, data: { theme: "espresso-leather" } },
      );
      await expect(preference).toBeOK();
      await click(page.getByRole(...named("button", ACCOUNT_COPY.signOut)), {
        state: "server",
      });
      await expect(page).toHaveURL("/login");
      await expect(page.getByRole("main")).toHaveCSS(
        "color",
        "rgb(246, 228, 192)",
      );
      await open(page, "/settings", { state: "server" });
      await expect(page).toHaveURL("/login");
    });
  });

  test.describe("use_case_sign_out_everywhere", () => {
    test("sign out everywhere submits without JavaScript and ends other sessions", {
      tag: "@webkit",
    }, async ({ account, newDevice }) => {
      const page = await (
        await newDevice({ javaScriptEnabled: false })
      ).newPage();
      const other = await (await newDevice()).newPage();
      await logIn(page, account, "/settings", { state: "server" });
      await logIn(other, account);
      const signOutEverywhere = page.getByRole(
        ...named("button", ACCOUNT_COPY.signOutEverywhere),
      );
      await expect(signOutEverywhere).toHaveCount(1);
      await click(signOutEverywhere, { state: "server" });
      await expect(page).toHaveURL("/login");
      await open(other, "/settings", { destinationUrl: "/login" });
      await expect(other).toHaveURL("/login");
    });
  });
});
