import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  type SessionUser,
} from "@/auth/session-token.ts";
import { readSessionSecret } from "@/env.ts";
import { HOME_PATH } from "@/routes.ts";
import { type OpenOptions, open } from "../stable/playwright.ts";

type Cookie = Parameters<BrowserContext["addCookies"]>[0][number];

// A session for account, as signing in starts one, but not `Secure`, as
// the site's is: WebKit, which the @webkit tests run in, drops Secure cookies
// on http://localhost. Tests about anything but signing in sign in with a
// session they make themselves, which skips the email and its link; the
// tests of signing in go through the pages (test/system/sign-in-pages.ts).
async function testSessionCookie(
  account: SessionUser,
  baseUrl: string,
): Promise<Cookie> {
  return {
    name: SESSION_COOKIE_NAME,
    value: await createSessionToken(account, readSessionSecret(), new Date()),
    url: baseUrl,
    httpOnly: true,
    sameSite: "Lax",
  };
}

// Signs the page's browser in as account, without opening a page.
export async function addSession(
  page: Page,
  account: SessionUser,
): Promise<void> {
  const { baseURL } = test.info().project.use;
  if (baseURL === undefined) {
    throw new Error("Signing in needs the config's baseURL");
  }
  await page.context().addCookies([await testSessionCookie(account, baseURL)]);
}

// Signs the page's browser in as account, and opens path, Home by default,
// which a signed-in browser stays on. A test that starts on another page
// passes its path rather than opening Home first: that one page load proves
// the session as well.
export async function logIn(
  page: Page,
  account: SessionUser,
  path = HOME_PATH,
  options: OpenOptions = {},
): Promise<void> {
  await addSession(page, account);
  await open(page, path, options);
  await expect(page).toHaveURL(path);
}
