import { expect, test } from "@playwright/test";
import { scanAccessibility } from "../../support/playwright/accessibility-scan.ts";
import {
  click,
  open,
  waitForCondition,
} from "../../support/stable/playwright.ts";

test.describe("Stable Playwright reads @webkit", () => {
  test("an ordinary action works when the title is empty", async ({ page }) => {
    await page.setContent(`
      <!doctype html>
      <html lang="en" data-hydrated>
        <title></title>
        <main>
          <h1>Reading list</h1>
          <button onclick="this.textContent = 'Saved'">Save</button>
        </main>
      </html>
    `);
    await click(page.getByRole("button", { name: "Save" }));
    await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  });

  test("axe reports an absent title", async ({ page }) => {
    await page.setContent(`
      <!doctype html>
      <html lang="en">
        <main><h1>Reading list</h1></main>
      </html>
    `);
    const problems = await scanAccessibility(page);
    expect(problems).toEqual([expect.stringContaining("document-title:")]);
  });

  test("a scan rejects a stale title before invoking axe", async ({ page }) => {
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
    await expect(scanAccessibility(page, { title })).rejects.toThrow(
      "toHaveTitle",
    );
  });

  test("a shared title does not make the destination ready", async ({
    page,
  }) => {
    const title = "Project Buddy";
    await page.setContent(`
      <!doctype html>
      <html lang="en">
        <title>${title}</title>
        <main><h1>Quest Overview</h1></main>
      </html>
    `);
    const destination = page.getByRole("heading", { name: "Tasks" });
    const deadline = 500;
    page.setDefaultTimeout(deadline);
    await expect(
      scanAccessibility(page, { title, destination }),
    ).rejects.toThrow("locator.waitFor");
  });

  test("opening a route waits for its expected redirect", async ({ page }) => {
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

  test("the named poll samples in the page and reports its deadline", async ({
    page,
  }) => {
    await page.setContent("<main></main>");
    const limit = 1000;
    await waitForCondition(
      page,
      "Ornament paint",
      () =>
        page.evaluate(() => {
          const main = document.querySelector("main");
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
