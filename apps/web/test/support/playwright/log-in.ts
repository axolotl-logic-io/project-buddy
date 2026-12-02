import { expect, type Page, test } from "@playwright/test";
import { type SessionUser, sessionCookie } from "@/auth/session-token.ts";
import { readSessionSecret } from "@/env.ts";
import { HOME_PATH } from "@/routes.ts";
import { type OpenOptions, open } from "../stable/playwright.ts";

const MS_PER_SECOND = 1000;

// Signs the page's browser in as account, without opening a page.
async function addSession(
  page: Page,
  account: SessionUser,
  signedInAt: Date = new Date(),
): Promise<void> {
  const { baseURL } = test.info().project.use;
  if (baseURL === undefined) {
    throw new Error("Signing in needs the config's baseURL");
  }
  const { maxAge, sameSite, ...cookie } = await sessionCookie(
    account,
    readSessionSecret(),
    signedInAt,
  );
  // Keep the browser cookie present when a test supplies an expired token.
  await page.context().addCookies([
    {
      ...cookie,
      domain: new URL(baseURL).hostname,
      sameSite: "Lax" satisfies Capitalize<typeof sameSite>,
      expires: Math.floor(Date.now() / MS_PER_SECOND) + maxAge,
    },
  ]);
}

// Signs the page's browser in as account, and opens path, Home by default,
// which a signed-in browser stays on. A test that starts on another page
// passes its path rather than opening Home first: that one page load proves
// the session as well.
async function logIn(
  page: Page,
  account: SessionUser,
  path = HOME_PATH,
  options: OpenOptions = {},
): Promise<void> {
  await addSession(page, account);
  await open(page, path, options);
  await expect(page).toHaveURL(path);
}

export { addSession, logIn };
