import { expect, test } from "@playwright/test";
import { scanAccessibility } from "../../support/playwright/accessibility-scan.ts";
import { named } from "../../support/stable/named.ts";
import {
  click,
  open,
  waitForCondition,
} from "../../support/stable/playwright.ts";

const SAVE = "Save";
const SAVED = "Saved";
const DESTINATION = "Tasks";

test.describe("stable Playwright helpers", () => {
  test.describe("server pages", () => {
    test.use({ javaScriptEnabled: false });

    test("opening a server page waits for the complete document", {
      tag: "@webkit",
    }, async ({ page }) => {
      await page.route("**/streamed", async (route) => {
        await route.fulfill({
          contentType: "text/html",
          body: `<noscript>
            <meta data-complete-page-refresh http-equiv="refresh" content="0;url=/complete">
          </noscript>
          <main hidden>Streamed document</main>`,
        });
      });
      const loaded = page.waitForEvent("load");
      await page.route("**/complete", async (route) => {
        await loaded;
        await route.fulfill({
          contentType: "text/html",
          body: "<main>Complete document</main>",
        });
      });

      await open(page, "/streamed", { state: "server" });

      expect(new URL(page.url()).pathname).toBe("/complete");
      await expect(page.getByRole("main")).toHaveText("Complete document");
    });
  });

  test("an ordinary action works when the title is empty", {
    tag: "@webkit",
  }, async ({ page }) => {
    await page.setContent(`
      <!doctype html>
      <html lang="en" data-hydrated>
        <title></title>
        <main>
          <h1>Reading list</h1>
          <button onclick="this.textContent = '${SAVED}'">${SAVE}</button>
        </main>
      </html>
    `);
    await click(page.getByRole(...named("button", SAVE)));
    await expect(page.getByRole(...named("button", SAVED))).toBeVisible();
  });

  test("axe reports an absent title", { tag: "@webkit" }, async ({ page }) => {
    await page.setContent(`
      <!doctype html>
      <html lang="en">
        <main><h1>Reading list</h1></main>
      </html>
    `);
    const problems = await scanAccessibility(page);
    expect(problems).toStrictEqual([
      expect.stringContaining("document-title:"),
    ]);
  });

  test("a scan rejects a stale title before invoking axe", {
    tag: "@webkit",
  }, async ({ page }) => {
    const title = "Running timer";
    await page.setContent("<title>Timer setup</title><main></main>");
    // If the scan starts while the setup metadata is still present, axe
    // reports that separately from a failure to reach the destination title.
    await page.evaluate(() => {
      Reflect.set(globalThis, "axe", {
        run(): never {
          throw new Error("Axe scanned the timer setup");
        },
      });
    });
    const deadline = 500;
    page.setDefaultTimeout(deadline);
    await expect(scanAccessibility(page, { title })).rejects.toThrow(
      "waitForFunction",
    );
  });

  test("a shared title does not make the destination ready", {
    tag: "@webkit",
  }, async ({ page }) => {
    const title = "Project Buddy";
    await page.setContent(`
      <!doctype html>
      <html lang="en">
        <title>${title}</title>
        <main><h1>Quest Overview</h1></main>
      </html>
    `);
    const destination = page.getByRole(...named("heading", DESTINATION));
    const deadline = 500;
    page.setDefaultTimeout(deadline);
    await expect(
      scanAccessibility(page, { title, destination }),
    ).rejects.toThrow("locator.waitFor");
  });

  test("opening a route waits for its expected redirect", {
    tag: "@webkit",
  }, async ({ page }) => {
    await page.route("**/protected", async (route) => {
      await route.fulfill({
        contentType: "text/html",
        body: "<html data-hydrated><main>Loading</main></html>",
      });
    });
    const deadline = 1000;
    page.setDefaultNavigationTimeout(deadline);
    await expect(
      open(page, "/protected", { destinationUrl: "/login" }),
    ).rejects.toThrow("waitForURL");
  });

  test("the named poll samples in the page and reports its deadline", {
    tag: "@webkit",
  }, async ({ page }) => {
    await page.setContent("<main></main>");
    const limit = 1000;
    await waitForCondition(
      page,
      "Ornament paint",
      () =>
        page.evaluate(() => {
          const main = document.body.firstElementChild;
          if (main?.textContent === "Painted") {
            return true;
          }
          requestAnimationFrame(() => {
            if (main !== null) {
              main.textContent = "Painted";
            }
          });
          return false;
        }),
      limit,
    );
    const deadline = 100;
    await expect(
      waitForCondition(page, "Another ornament", () => false, deadline),
    ).rejects.toThrow("Another ornament never appeared within 100 ms");
  });
});
