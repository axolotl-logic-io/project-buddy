// "use_case_session_expired" in use-cases/access.md: the signed-out access
// gate for a session that lapsed, which only the built site's proxy shows.
// "use_case_open_missing_page" in use-cases/performances.md: a missing
// rite must render its notice without aborting the streamed response.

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
import { named } from "../support/stable/named.ts";
import { click, open } from "../support/stable/playwright.ts";
import { expectSignedInFor30Days, signInByLink } from "./sign-in-pages.ts";

const MS_PER_DAY = 86_400_000;
const DAYS_SINCE_LAST_SIGN_IN = 31;

test.describe("use_case_open_missing_page", () => {
  test("a missing rite shows the page notice and a link back to Quests", {
    tag: ["@feedback-recovery", "@webkit"],
  }, async ({ account, page }) => {
    await addSession(page, account);

    const path = `/grimoire/${crypto.randomUUID()}`;
    const response = await open(page, path);
    const html = await response?.text();

    expect(response?.status()).toBe(HTTP_STATUS.ok);
    expect
      .soft(html, "streamed fallback")
      .not.toContain("NEXT_HTTP_ERROR_FALLBACK");
    await expect(page).toHaveURL(path);
    const main = page.getByRole("main");
    await expect(
      main.getByRole(...named("heading", PROBLEMS_COPY.notFoundHeading)),
    ).toBeVisible();
    await expect(main.getByText(PROBLEMS_COPY.pageNotFound)).toBeVisible();
    const quests = main.getByRole(...named("link", PROBLEMS_COPY.questsLink));
    await expect(quests).toBeVisible();
    await expect(quests).toHaveAttribute("href", "/quests");
  });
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
    const quests = page
      .getByRole("main")
      .getByRole(...named("link", QUESTS_COPY.headerLink));
    await click(quests);
    await expect(page).toHaveURL("/login");
    await expect(
      page.getByRole(...named("region", SITE_COPY.breadcrumbs)),
    ).not.toHaveAttribute("aria-busy");

    await open(page, `/missing/${crypto.randomUUID()}`, {
      destinationUrl: "/login",
    });
    await expect(page).toHaveURL("/login");
  });

  await test.step("signing in again lasts another 30 days", async () => {
    await signInByLink(page, account.email);

    await expectSignedInFor30Days(context);
    await open(page, "/quests");
    await expect(page).toHaveURL("/quests");
  });
});
