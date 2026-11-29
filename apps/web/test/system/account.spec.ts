// use-cases/accounts.md: signing out of one browser or of every one, from
// Settings. Another browser is one from newDevice, which shares
// nothing with the test's. The page's usage and name are server and
// component tests in test/component-integration/app/(workspace)/settings/.

import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import { HOME_PATH } from "@/routes.ts";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { LINK_PAGE_COPY } from "@/ui/copy/login.ts";
import { type NewDevice, test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { waitForHydrated } from "./page-helpers.ts";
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
  await page.goto(SECURITY_PATH);
}

test("use_case_sign_out", { tag: "@product-outcome" }, async ({
  account,
  newDevice,
  page,
}) => {
  const link = await newSignInLink(page, account.email);
  await logIn(page, account, SECURITY_PATH);
  const other = await anotherBrowser(newDevice, account, "/quests");

  await test.step("Sign out shows the sign-in page", async () => {
    await page
      .getByRole("button", { exact: true, name: ACCOUNT_COPY.signOut })
      .click();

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
    await page.goto("/quests");
    await expect(page).toHaveURL("/login");
    await page.goto("/settings");
    await expect(page).toHaveURL("/login");
  });

  await test.step("her other browser stays signed in", async () => {
    await other.reload();

    await expect(other).toHaveURL("/quests");
  });

  await test.step("a link from the last 30 minutes still signs her in", async () => {
    await page.goto(link);
    await page.getByRole("button", { name: LINK_PAGE_COPY.continue }).click();

    await expect(page).toHaveURL(HOME_PATH);
    await page.goto("/settings");
    await expect(page).toHaveURL("/settings");
  });
});

// The dialog Sign out everywhere opens, to confirm.
function signOutEverywhereDialog(page: Page): Locator {
  return page.getByRole("alertdialog", {
    name: ACCOUNT_COPY.signOutEverywhereTitle,
  });
}

// In Settings, presses Sign out everywhere, and checks the dialog
// says what it does before she answers it with answer.
async function answerSignOutEverywhere(
  page: Page,
  answer: string,
): Promise<void> {
  const dialog = signOutEverywhereDialog(page);
  const trigger = page.getByRole("button", {
    name: ACCOUNT_COPY.signOutEverywhere,
  });
  await waitForHydrated(trigger);
  await trigger.click();
  await expect(dialog).toHaveAccessibleDescription(
    ACCOUNT_COPY.signOutEverywhereDescription,
  );
  await dialog.getByRole("button", { name: answer }).click();
}

test("use_case_sign_out_everywhere", { tag: "@product-outcome" }, async ({
  account,
  newDevice,
  page,
  testData,
}) => {
  const quest = await testData.quest();
  const link = await newSignInLink(page, account.email);
  await logIn(page, account, SECURITY_PATH);
  const other = await anotherBrowser(newDevice, account, `/quests/${quest.id}`);

  await test.step("cancelling changes nothing", async () => {
    await answerSignOutEverywhere(page, ACCOUNT_COPY.stay);

    await expect(signOutEverywhereDialog(page)).toBeHidden();
    await page.reload();
    await expect(page).toHaveURL(SECURITY_PATH);
    await openSecurity(page);
  });

  await test.step("once she confirms, this browser shows the sign-in page", async () => {
    await answerSignOutEverywhere(page, ACCOUNT_COPY.signOutEverywhere);

    await expect(page).toHaveURL("/login");
  });

  await test.step("the other browser shows the sign-in page at its next page", async () => {
    await other.goto("/quests");

    await expect(other).toHaveURL("/login");
  });

  await test.step("a link sent before no longer signs her in", async () => {
    await page.goto(link);

    await expect(page.getByText(LINK_PAGE_COPY.expired)).toBeVisible();
    await expect(
      page.getByRole("button", { name: LINK_PAGE_COPY.continue }),
    ).toHaveCount(0);
  });

  await test.step("a new link signs her in as usual", async () => {
    await signInByLink(page, account.email);

    await page.goto("/settings");
    await expect(page).toHaveURL("/settings");
  });
});

test.describe("use_case_sign_out", () => {
  test("sign out submits without JavaScript", {
    tag: ["@product-outcome", "@webkit"],
  }, async ({ account, newDevice }) => {
    const device = await newDevice({ javaScriptEnabled: false });
    const page = await device.newPage();
    await logIn(page, account, "/settings");
    await page
      .getByRole("button", { name: ACCOUNT_COPY.signOut, exact: true })
      .click();
    await expect(page).toHaveURL("/login");
    await page.goto("/settings");
    await expect(page).toHaveURL("/login");
  });
});

test.describe("use_case_sign_out_everywhere", () => {
  test("sign out everywhere submits without JavaScript and ends other sessions", {
    tag: ["@product-outcome", "@webkit"],
  }, async ({ account, newDevice }) => {
    const page = await (
      await newDevice({ javaScriptEnabled: false })
    ).newPage();
    const other = await (await newDevice()).newPage();
    await logIn(page, account, "/settings");
    await logIn(other, account);
    await page
      .locator("noscript")
      .getByRole("button", {
        name: ACCOUNT_COPY.signOutEverywhere,
        exact: true,
      })
      .click();
    await expect(page).toHaveURL("/login");
    await other.goto("/settings");
    await expect(other).toHaveURL("/login");
  });
});
