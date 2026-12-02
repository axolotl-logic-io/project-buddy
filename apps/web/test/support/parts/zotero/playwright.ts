import { expect, type Locator, type Page, test } from "@playwright/test";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { named } from "../../stable/named.ts";
import { click } from "../../stable/playwright.ts";

// Wait for this Sync's reply and for the List page to finish applying it.
// The list and its last sync status still show the previous result in flight.
async function syncZoteroList(page: Page): Promise<void> {
  await test.step("Sync the Zotero Collection list", async () => {
    const ready = page.getByRole(
      ...named("button", ZOTERO_COPY.list.sync, { disabled: false }),
    );
    const listUrl = new URL(page.url());
    const [reply] = await Promise.all([
      page.waitForResponse(async (response) => {
        const request = response.request();
        const url = new URL(request.url());
        return (
          url.origin === listUrl.origin &&
          url.pathname === listUrl.pathname &&
          request.method() === "POST" &&
          (await request.headerValue("next-action")) !== null
        );
      }),
      click(ready),
    ]);
    expect(reply.ok(), "Zotero sync HTTP response").toBe(true);
    // Next.js can leave the response stream open after React applies the reply.
    await ready.waitFor({ state: "visible" });
  });
}

function worksCitedTitle(references: Locator): Locator {
  // The bibliography keeps source italics, which have no distinctive role.
  return references.locator("i");
}

export { syncZoteroList, worksCitedTitle };
