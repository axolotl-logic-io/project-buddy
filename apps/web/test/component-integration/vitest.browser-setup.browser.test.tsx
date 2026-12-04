// The browser tests' setup file (vitest.browser-setup.ts), in Chromium,
// WebKit and Firefox: a test's page holds focus from its start, so a script's
// focus() and the keys after it reach the element; and scrolling a test's
// page leaves Vitest's runner page, which holds it, where it is, so nothing
// pinned to the top of the window moves above it in a later test.

import { afterEach, describe, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { LAPTOP_VIEWPORT } from "../support/stable/browser.ts";

// How many windows tall the test's page is, so it scrolls.
const SCREENS = 4;

describe("Vitest browser setup", () => {
  // The runner page too, so a regression fails this test alone rather than
  // cutting off what later files pin to the top.
  afterEach(() => {
    document.body.replaceChildren();
    window.scrollTo(0, 0);
    window.parent.document.scrollingElement?.scrollTo(0, 0);
  });

  // First in the file, while the file's page is new. In Firefox, whether a
  // focus() in a page without focus takes depends on timing (#1466).
  test("a new test page holds focus, so a script's focus() and the keys after it reach the element", async () => {
    expect(document.hasFocus()).toBe(true);

    const box = document.createElement("input");
    box.type = "checkbox";
    box.setAttribute("aria-label", "Done");
    const next = document.createElement("button");
    next.textContent = "Next";
    document.body.append(box, next);

    box.focus();

    expect(document.activeElement).toBe(box);

    await userEvent.keyboard(" ");

    expect(box.checked).toBe(true);

    await userEvent.tab();

    expect(document.activeElement).toBe(next);
  });

  test("scrolling a test's page or focusing in it leaves the runner page unscrolled", async () => {
    await page.viewport(LAPTOP_VIEWPORT.width, LAPTOP_VIEWPORT.height);
    const tall = document.createElement("div");
    tall.style.height = `${LAPTOP_VIEWPORT.height * SCREENS}px`;
    const end = document.createElement("textarea");
    document.body.append(tall, end);
    end.scrollIntoView({ block: "end" });
    end.focus();
    const runner = window.parent.document.scrollingElement;
    runner?.scrollTo(0, LAPTOP_VIEWPORT.height);

    expect(window.scrollY).toBeGreaterThan(0);
    expect(runner?.scrollTop).toBe(0);
  });
});
