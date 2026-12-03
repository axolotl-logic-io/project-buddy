import { describe, expect, test } from "vitest";
import { checkLintFixture } from "./lint-fixtures.ts";

const MESSAGE = "must make an assertion or call another assertion helper";

describe("playwright assertion helpers", () => {
  test("requires Playwright assertion helpers to assert an outcome", async ({
    signal,
  }) => {
    await expect(
      checkLintFixture(
        {
          rules: ["playwright-assertion-helpers"],
          samples: {
            "test/example/sign-in-pages.ts": [
              ['import { expect } from "@playwright/test";'],
              [
                "async function expectSignIn(page) { await page.goto('/'); }",
                MESSAGE,
              ],
              ["function expectReference() { return expect; }", MESSAGE],
              ["function expectSelf() { expectSelf(); }", MESSAGE],
              [
                "function expectUnused() { function check() { expect(ready).toBe(true); } }",
                MESSAGE,
              ],
              [
                "function expectStored() { const check = () => expect(ready).toBe(true); }",
                MESSAGE,
              ],
              [
                "async function expectLoaded(page) { await expect(page).toHaveURL('/'); }",
              ],
              ["async function openPage(page) { await page.goto('/'); }"],
            ],
            "test/support/playwright/assertions.ts": [
              ['import { expect } from "@playwright/test";'],
              ["const expectMain = () => main;", MESSAGE],
              [
                "const expectMissingValue = function () { return value; };",
                MESSAGE,
              ],
              ["const expectPresent = () => expect(value).toBe(true);"],
              [
                "const expectReadiness = function () { return expect.poll(read).toBe(true); };",
              ],
              ["function expectSummary() { expect.soft(value).toBe(true); }"],
              ["async function expectOutcome() { await expectLoaded(page); }"],
              ["function expectFromKit() { kit.expectLoaded(page); }"],
            ],
            "test/support/parts/example/playwright.ts": [
              ['import { expect } from "@playwright/test";'],
              ["const kit = { expectMissing() { return main(); } };", MESSAGE],
              ["class Kit { expectMissing() { return main(); } }", MESSAGE],
              ["const props = { expectTitle: () => title };", MESSAGE],
              [
                "const checkedKit = { expectReady() { return expect(ready).toBe(true); } };",
              ],
            ],
            "test/acceptance/example.spec.ts": [
              [
                "function expectBoth() { return Promise.all(pages.map(page => expect(page).toHaveTitle(title))); }",
              ],
            ],
            "test/example/ordinary.test.ts": [
              ['import { expect } from "vitest";'],
              ["function expectValue() { return 2; }"],
            ],
          },
        },
        signal,
      ),
    ).resolves.toStrictEqual([]);
  });
});
