// The browser projects' provider (vitest.browser-provider.mts), in Chromium,
// WebKit and Firefox: each Firefox page has a browser of its own. Firefox's
// parent process keeps one mouse capture and one pointer capture for all
// its pages, so a page that shared a browser with another test page took
// that page's clicks, hovers and drags while either held the mouse button
// down (#1466). Chromium and WebKit pages share their browser.

import { describe, expect, test } from "vitest";
import { commands, server } from "vitest/browser";

describe("Vitest browser provider", () => {
  test("a page the provider opens beside this one shares its browser only outside Firefox", async () => {
    await expect(commands.sharesBrowserWithNewPage()).resolves.toBe(
      server.browser !== "firefox",
    );
  });
});
