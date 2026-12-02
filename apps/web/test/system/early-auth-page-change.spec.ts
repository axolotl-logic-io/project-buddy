import { expect, type Page } from "@playwright/test";
import { CREDITS_COPY } from "@/ui/copy/credits.ts";
import { LOGIN_COPY } from "@/ui/copy/login.ts";
import { SIGNUP_COPY } from "@/ui/copy/signup.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { sitePanel } from "../support/parts/site-panel/playwright.ts";
import { streamBoundary } from "../support/parts/streamed-page/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { named } from "../support/stable/named.ts";
import { click, open, press } from "../support/stable/playwright.ts";
import { holdPageResponse } from "./hold-page-response.ts";

const SIGNUP_REQUEST = /\/signup(?:\?|$)/u;
const STREAM_REVEAL = /\$RC\("(?<boundaryId>B:[a-z0-9]+)","S:[a-z0-9]+"\)/gu;
const REVEAL_HEADER = "reveal-sign-in-header";

// Release the streamed sign-in header fragment only after Sign up starts.
// React supplies the HTML and performs its own reveal and hydration.
async function deferSignInHeader(page: Page): Promise<() => Promise<void>> {
  const boundary = Promise.withResolvers<string>();
  await page.route("/login", async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const reveals = [...html.matchAll(STREAM_REVEAL)];
    expect(reveals).toHaveLength(1);
    const [match] = reveals;
    const [reveal] = match ?? [];
    const { boundaryId } = match?.groups ?? {};
    if (reveal === undefined || boundaryId === undefined) {
      throw new Error("Expected the streamed sign-in header fragment");
    }
    // Let $RC mark the boundary as ready to reveal. Hold the commit ($RV),
    // so React leaves the fallback in place rather than hydrating it anew.
    const body = html.replace(
      reveal,
      `{
        const resume = new Promise(resolve => {
          document.addEventListener("${REVEAL_HEADER}", resolve, { once: true });
        });
        const commit = $RV;
        $RV = batch => resume.then(() => commit(batch));
        ${reveal};
      }`,
    );
    await route.fulfill({ response, body });
    boundary.resolve(boundaryId);
  });
  return async (): Promise<void> => {
    const template = streamBoundary(page, await boundary.promise);
    await expect(template).toBeAttached();
    await page.evaluate((event) => {
      document.dispatchEvent(new Event(event));
    }, REVEAL_HEADER);
    await expect(template).toHaveCount(0);
  };
}

test.describe("use_case_change_auth_page", () => {
  test("before the sign-in header finishes streaming", {
    tag: "@feedback-recovery",
  }, async ({ page }) => {
    const revealHeader = await deferSignInHeader(page);
    const signUp = page.getByRole(...named("link", LOGIN_COPY.signUpLink));
    const band = page.getByRole(...named("region", SITE_COPY.breadcrumbs));
    const status = band.getByRole("status");
    const openPanel = sitePanel.trigger(band);
    const panel = sitePanel.dialog(page);

    await holdPageResponse(
      page,
      SIGNUP_REQUEST,
      async ({ requested, release }) => {
        await open(page, "/login", { state: "pending" });
        await click(signUp, { noWaitAfter: true, state: "pending" });
        await requested;
        await revealHeader();

        await expect(page.getByText(LOGIN_COPY.intro)).toBeVisible();
        await expect(band).toHaveAttribute("aria-busy", "true");
        await expect(status).toHaveText(SITE_COPY.loading);
        await expect(openPanel).toBeEnabled();
        await press(openPanel, "Enter");
        const closePanel = sitePanel.closeButton(page);
        await expect(closePanel).toBeFocused();
        await expect(
          panel.getByRole(...named("link", CREDITS_COPY.panelLink)),
        ).toBeVisible();
        await press(closePanel, "Enter");
        await expect(panel).toBeHidden();
        await expect(openPanel).toBeFocused();

        release();
        await expect(page.getByText(SIGNUP_COPY.intro)).toBeVisible();
        await expect(band).not.toHaveAttribute("aria-busy");
      },
    );
  });
});
