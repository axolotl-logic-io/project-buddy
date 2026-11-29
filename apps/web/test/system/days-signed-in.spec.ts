// Reporting a signed-in visit, in the built site, where only the real App
// Router shows whether the report holds up the rest of the page.

import { expect } from "@playwright/test";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";
import { PROFILE_COPY } from "@/ui/copy/profile.ts";
import { test } from "./fixtures.ts";
import { addSession, logIn } from "./log-in.ts";
import { waitForHydrated } from "./page-helpers.ts";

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
      await page.goto(`/grimoire/${rite.id}`);
      await reported.promise;
      const ending = page.getByLabel(GRIMOIRE_COPY.ending);
      await waitForHydrated(ending);
      await ending.selectOption("conclude");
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
    await page.goto("/profile");
    await expect(
      page.getByRole("region", { name: PROFILE_COPY.daysHeading }),
    ).toContainText(`1 ${PROFILE_COPY.daysUnit(1)}`);
  });
});
