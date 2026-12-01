// Reporting a signed-in visit, in the built site, where only the real App
// Router shows whether the report holds up the rest of the page.

import { expect } from "@playwright/test";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";
import { PROFILE_COPY } from "@/ui/copy/profile.ts";
import { test } from "../support/playwright/fixtures.ts";
import { addSession, logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import { open, select } from "../support/stable/playwright.ts";

test.describe("use_case_days_signed_in", () => {
  test("the page hydrates and responds while its visit report is unanswered", {
    tag: "@product-outcome",
  }, async ({ account, page, testData }) => {
    const rite = await testData.rite("Morning pages");
    await logIn(page, account);
    // The page posts nothing else until the user saves, so the held POST
    // is the visit report, however the page sends it.
    const reported = Promise.withResolvers<void>();
    const answer = Promise.withResolvers<void>();
    await page.route("**/*", async (route) => {
      if (route.request().method() !== "POST") {
        await route.fallback();
        return;
      }
      reported.resolve();
      await answer.promise;
      await route.continue();
    });
    try {
      await open(page, `/grimoire/${rite.id}`);
      await reported.promise;
      const ending = page.getByLabel(GRIMOIRE_COPY.ending);
      await select(ending, "conclude");
      await expect(page.getByLabel(GRIMOIRE_COPY.finalReply)).toBeVisible();
    } finally {
      answer.resolve();
      await page.unrouteAll({ behavior: "wait" });
    }
  });

  test("Profile opened as the day's first page counts that visit", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    await addSession(page, account);
    await open(page, "/profile");
    await expect(
      page.getByRole(...named("region", PROFILE_COPY.daysHeading)),
    ).toContainText(`1 ${PROFILE_COPY.daysUnit(1)}`);
  });

  test("Profile counts its visit without loading itself again, so leaving it goes where the user went", {
    tag: ["@product-outcome", "@webkit"],
  }, async ({ account, page, testData }) => {
    const rite = await testData.rite("Morning pages");
    // A fetch of Profile itself, other than a prefetch, is held. WebKit
    // cancels a leaving page's fetches, and the App Router answers a
    // cancelled fetch of the page by loading it again in place of the page
    // the user went to.
    await page.route(
      (url) => url.pathname === "/profile" && url.searchParams.has("_rsc"),
      async (route) => {
        const headers = route.request().headers();
        if (
          "next-router-prefetch" in headers ||
          "next-router-segment-prefetch" in headers
        ) {
          await route.fallback();
          return;
        }
        await new Promise<never>(() => undefined);
      },
    );
    try {
      await logIn(page, account, "/profile");
      await expect(
        page.getByRole(...named("region", PROFILE_COPY.daysHeading)),
      ).toContainText(`1 ${PROFILE_COPY.daysUnit(1)}`);
      await open(page, `/grimoire/${rite.id}`);
      await expect(page).toHaveURL(`/grimoire/${rite.id}`);
      await expect(
        page.getByRole(...named("heading", rite.name, { level: 1 })),
      ).toBeVisible();
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });
});
