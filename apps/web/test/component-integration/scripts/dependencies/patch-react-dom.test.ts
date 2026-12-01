// The React DOM that Next bundles, as the site's build patches it
// (scripts/dependencies/patch-react-dom.mts), in a browser: hiding an
// Activity whose content hasn't hydrated hides that content and nothing
// after it (#1315).
import { chromium } from "@playwright/test";
import { expect, test } from "vitest";
import { withNextProject } from "../../../support/next-project/next-project-test-kit.ts";

test("hiding an Activity that hasn't hydrated leaves the content after it shown", {
  timeout: 90_000,
}, async () => {
  await withNextProject(
    {
      name: "react-dom-activity-",
      files: {
        "app/layout.tsx": new URL(
          "./fixtures/activity-layout.tsx",
          import.meta.url,
        ),
        "app/page.tsx": new URL(
          "./fixtures/activity-page.tsx",
          import.meta.url,
        ),
      },
    },
    async (origin): Promise<void> => {
      const browser = await chromium.launch();
      try {
        const page = await browser.newPage();
        await page.goto(origin);
        const notHydrated = page.getByText("Not hydrated");
        const after = page.getByText("After the Activity");
        // The button is enabled once the page around the Activity has
        // hydrated, and clicking waits for that.
        await page.getByRole("button", { name: "Hide" }).click();
        await notHydrated.waitFor({ state: "hidden" });

        expect(
          await after.isVisible(),
          "the content after the Activity is shown",
        ).toBe(true);
      } finally {
        await browser.close();
      }
    },
  );
});
