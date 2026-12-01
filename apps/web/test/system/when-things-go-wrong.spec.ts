// "use_case_session_expired" in use-cases/access.md: the signed-out access
// gate for a session that lapsed, which only the built site's proxy shows.
// The missing rite status also needs the built site's request routing.
// Other failure cases are in Vitest, such as
// test/component-integration/performances/messages.server.test.ts and
// the storage-unavailable.server.test.ts files.

import { type BrowserContext, expect, type Page } from "@playwright/test";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  type SessionUser,
} from "@/auth/session-token.ts";
import { readSessionSecret } from "@/env.ts";
import { HTTP_STATUS } from "@/http-status.ts";
import { PROBLEMS_COPY } from "@/ui/copy/problems.ts";
import { QUESTS_COPY } from "@/ui/copy/quests.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { test } from "../support/playwright/fixtures.ts";
import { addSession, logIn } from "../support/playwright/log-in.ts";
import { waitForHydrated } from "./page-helpers.ts";
import { expectSignedInFor30Days, signInByLink } from "./sign-in-pages.ts";

const MS_PER_DAY = 86_400_000;
const DAYS_SINCE_LAST_SIGN_IN = 31;

test("use_case_open_missing_page: a missing rite returns a 404 page", {
  tag: "@feedback-recovery",
}, async ({ account, page }) => {
  await addSession(page, account);

  const response = await page.request.get(`/grimoire/${crypto.randomUUID()}`, {
    maxRedirects: 0,
  });
  const html = await response.text();

  expect.soft(response.status()).toBe(HTTP_STATUS.notFound);
  const { "cache-control": cacheControl } = response.headers();
  expect.soft(cacheControl).toContain("no-store");
  expect
    .soft(html.includes("NEXT_HTTP_ERROR_FALLBACK"), "streamed fallback")
    .toBe(false);
  const heading = await page.evaluate((documentHtml) => {
    const doc = new DOMParser().parseFromString(documentHtml, "text/html");
    return doc.querySelector("main h1")?.textContent;
  }, html);
  expect(heading).toBe(PROBLEMS_COPY.notFoundHeading);
});

// Swaps the browser's session for one of account's that lapsed long ago,
// as if she had signed in more than a month before.
async function expireSession(
  context: BrowserContext,
  page: Page,
  account: SessionUser,
): Promise<void> {
  const signedInAt = new Date(
    Date.now() - DAYS_SINCE_LAST_SIGN_IN * MS_PER_DAY,
  );
  const value = await createSessionToken(
    account,
    readSessionSecret(),
    signedInAt,
  );
  await context.clearCookies();
  await context.addCookies([
    { name: SESSION_COOKIE_NAME, value, url: new URL(page.url()).origin },
  ]);
}

test("use_case_session_expired", { tag: "@feedback-recovery" }, async ({
  account,
  context,
  page,
}) => {
  await logIn(page, account);
  await expireSession(context, page, account);

  await test.step("every page shows the sign-in page", async () => {
    const quests = page.getByRole("main").getByRole("link", {
      name: QUESTS_COPY.headerLink,
      exact: true,
    });
    await waitForHydrated(quests);
    await quests.click();
    await expect(page).toHaveURL("/login");
    await expect(
      page.getByRole("region", { name: SITE_COPY.breadcrumbs }),
    ).not.toHaveAttribute("aria-busy");

    await page.goto(`/missing/${crypto.randomUUID()}`);
    await expect(page).toHaveURL("/login");
  });

  await test.step("signing in again lasts another 30 days", async () => {
    await signInByLink(page, account.email);

    await expectSignedInFor30Days(context);
    await page.goto("/quests");
    await expect(page).toHaveURL("/quests");
  });
});
