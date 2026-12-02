import { cpSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { expect, test } from "vitest";
import { z } from "zod";
import {
  ensureScratchDirectory,
  scratchDirectory,
} from "../support/scratch-directory.mts";
import { subprocesses } from "../support/subprocess-test-kit.mts";

const ROOT = resolve(import.meta.dirname, "../../../..");
const CONFIG_FILES: readonly string[] = [
  ".gitignore",
  "biome.jsonc",
  "lint",
  "apps/web/biome.jsonc",
  "apps/web/lint",
];

function waitFor(method: string, argument = ""): string {
  return `page.${method}(${argument});`;
}

const REPORT = z.object({
  diagnostics: z.array(
    z.object({
      severity: z.literal("error"),
      category: z.literal("plugin"),
      message: z.string(),
      location: z.object({
        path: z.string(),
        start: z.object({ line: z.number() }),
      }),
    }),
  ),
});

const VITEST_EXAMPLES: readonly (readonly [string, string?])[] = [
  ["control.getBoundingClientRect();", "boxOf"],
  ["control?.getBoundingClientRect();", "boxOfNow"],
  ["await vi.waitFor(() => ready());", "waitForCondition"],
  ["await new Promise(requestAnimationFrame);", "nextRenderingUpdate"],
  ["window.requestAnimationFrame(frame);", "nextRenderingUpdate"],
  ["panel.getAnimations({ subtree: true });", "settled"],
  ["await document.fonts.ready;", "settled"],
  ["await userEvent.tab();", "tabForward"],
  ["await boxOf(control);"],
  ["boxOfNow(control);"],
  ["await expect.element(control).toBeVisible();"],
  ["await waitForCondition(name, painted, limit);"],
  ["await settled();"],
  ["await nextRenderingUpdate();"],
  ["animationsOf(panel);"],
  ["await tabForward();"],
];

function partExamples(
  runner: "browser" | "playwright",
): readonly (readonly [string, string?])[] {
  const message = "stable browser or Playwright verbs";
  return [
    ['import { settle } from "../../stable/in-page.ts";', message],
    ['import "../../stable/in-page.ts";', message],
    ['const core = import("../../stable/in-page.ts");', message],
    [`import { settled } from "../../stable/${runner}.ts";`],
  ];
}

const FIRST = "first";
const CLOSEST = "closest";
const QUERY = "querySelector";

const LOCATOR_EXAMPLES: readonly (readonly [string, string?])[] = [
  ["rows.first();", "toHaveText"],
  ["rows.last();", "toHaveText"],
  ["rows.nth(1);", "toHaveText"],
  ["rows?.nth(1);", "toHaveText"],
  [`rows["${FIRST}"]();`, "toHaveText"],
  ["const { last } = rows;", "toHaveText"],
  ['page.locator("main");', "part kit"],
  [`root.${QUERY}("main");`, "part kit"],
  ['root.querySelectorAll("button");', "part kit"],
  ['root?.closest("main");', "part kit"],
  [`root["${CLOSEST}"]("main");`, "part kit"],
  ["const { querySelector } = root;", "part kit"],
  ['page.getByRole("button", { name: label });', "named"],
  ['page.getByRole("button", { disabled: true, name });', "named"],
  ['page.getByRole("heading", { level: 1 });'],
  ['page.getByRole(...named("button", label));'],
  ['page.getByRole(...named("button", containing(label)));'],
  ['await expect(rows).toHaveText(["one", "two"]);'],
  ["const [first, last] = rows;"],
  ['test("looks up a name", () => {});'],
];

const WEB_FIRST_EXAMPLES: readonly (readonly [string, string?])[] = [
  ['import { test } from "../support/playwright/fixtures.ts";'],
  ["await page.textContent(selector);", "toHaveText"],
  ["await control.innerText();", "toHaveText"],
  ["await control.innerHTML();", "toHaveJSProperty"],
  ["await control.inputValue();", "toHaveValue"],
  ['await control.getAttribute("aria-label");', "toHaveAttribute"],
  ["await control.isChecked();", "toBeChecked"],
  ["await control.isEnabled();", "toBeEnabled"],
  ["await control.isDisabled();", "toBeDisabled"],
  ["await control.isEditable();", "toBeEditable"],
  ['await rows?.["count"]();', "toHaveCount"],
  ["await rows.allTextContents();", "toHaveText"],
  ["await rows.allInnerTexts();", "toHaveText"],
  ['await expect(control).toHaveText( "Home" );'],
  ["await expect(rows).toHaveCount( 2 );"],
  ['await control.evaluate((node) => node.getAttribute("aria-label"));'],
];

const BROWSER_SCOPE_MESSAGE =
  "Pass this value as the Playwright call's argument";
const BROWSER_SCOPE_EXAMPLES: readonly (readonly [string, string?])[] = [
  ['import { label as copy } from "./labels.ts";'],
  ['import type { Mode } from "./mode.ts";'],
  ['const title = "Home";'],
  ["page.evaluate(() => document.title === title);", BROWSER_SCOPE_MESSAGE],
  [
    "link.evaluate((node) => node.textContent === copy);",
    BROWSER_SCOPE_MESSAGE,
  ],
  [
    "links.evaluateAll((nodes) => nodes.some((node) => node.textContent === title));",
    BROWSER_SCOPE_MESSAGE,
  ],
  [
    "page.evaluateHandle(function () { return { title }; });",
    BROWSER_SCOPE_MESSAGE,
  ],
  [
    "context.addInitScript(() => { document.title = title; });",
    BROWSER_SCOPE_MESSAGE,
  ],
  [
    'page[ "addInitScript" ](() => { document.title = title; });',
    BROWSER_SCOPE_MESSAGE,
  ],
  [
    "function read({ heading }: Labels) { return page.evaluate(() => heading); }",
    BROWSER_SCOPE_MESSAGE,
  ],
  [
    '{ const path = "/quests"; page.evaluate(() => location.pathname === path); }',
    BROWSER_SCOPE_MESSAGE,
  ],
  ["page.evaluate((title) => document.title === title, title);"],
  [
    "link.evaluate((node, { title }) => node.textContent === title, { title });",
  ],
  ['page.evaluate(() => { const title = "Quests"; return { title }; });'],
  ["{ const document = fakeDocument; use(document); }"],
  ["page.evaluate(() => document.title);"],
  ["page.evaluate(() => globalThis.location.href);"],
  ['page.evaluate(() => { const mode: Mode = "dark"; return mode; });'],
];

test("stable verbs lint redirects raw reads and guards the part kits", async ({
  signal,
  task,
}) => {
  const fixture = scratchDirectory("playwright-lint");
  try {
    const app = join(fixture, "apps/web");
    for (const file of CONFIG_FILES) {
      cpSync(join(ROOT, file), join(fixture, file), { recursive: true });
    }
    const boxMethod = "boundingBox";
    const testBudget = "timeout: SYSTEM_TEST_TIMEOUT_MS";
    const sharedBudget = `${testBudget}, expect: { ${testBudget} }`;
    const budgetMessage = "both the system test and assertion timeouts";
    const deadlineMessage =
      "Use the shared system test deadline for readiness waits.";
    const actions: readonly (readonly [string, string?])[] = [
      ['import type { Page } from "@playwright/test";'],
      ["control.boundingBox();", "boxOf"],
      ["page?.boundingBox();", "boxOf"],
      ["control.boundingBox?.();", "boxOf"],
      [`page["${boxMethod}"]();`, "boxOf"],
      ["const measure = control.boundingBox;", "boxOf"],
      ["const { boundingBox: getBox } = control;", "boxOf"],
      ["const { boundingBox } = control;", "boxOf"],
      ["const { click: activate } = control;", "click"],
      ["control.isVisible();", "toBeVisible"],
      ["control.isHidden();", "toBeHidden"],
      [waitFor("waitForTimeout", "100"), "web-first assertion"],
      [waitFor("waitForLoadState"), "web-first assertion"],
      [waitFor("waitForSelector", '"h1"'), "web-first assertion"],
      [waitFor("waitForFunction", "() => true"), "waitForCondition"],
      ['page.emulateMedia({ reducedMotion: "reduce" });', "reduceMotion"],
      ["page.emulateMedia(options);", "reduceMotion"],
      ["page.emulateMedia({ ...options });", "reduceMotion"],
      ["const media = page.emulateMedia;", "reduceMotion"],
      ["const { emulateMedia } = page;", "reduceMotion"],
      ["page.reload();", "revisit"],
      ["const browserTab = page;"],
      ["browserTab.reload();", "revisit"],
      ["function refresh(tab: Page) { return tab.reload(); }", "revisit"],
      ["service.reload();"],
      ['page.keyboard.press("Tab");', "tabForward"],
      ['page.keyboard.press("Tab", { delay: 2 });', "tabForward"],
      ["const keyboard = page.keyboard;"],
      ['keyboard.press("Tab");', "tabForward"],
      ['keyboard?.press("Tab");', "tabForward"],
      ['keyboard.press("Escape");', "press"],
      ['control.press("Tab");', "press"],
      ["control.click();", "click"],
      ['page.keyboard.press("Escape");', "press"],
      ['page.emulateMedia({ colorScheme: "dark" });'],
      ['page.emulateMedia({ label: "reducedMotion" });'],
      ["page.emulateMedia({ colorScheme });"],
      ["await click(control);"],
      ["await expect(control).toBeVisible();"],
    ];
    const samples: Record<string, readonly (readonly [string, string?])[]> = {
      "test/acceptance/date-lists.spec.ts": LOCATOR_EXAMPLES,
      "test/acceptance/web-first.spec.ts": WEB_FIRST_EXAMPLES,
      "test/system/browser-scope.spec.ts": BROWSER_SCOPE_EXAMPLES,
      "test/support/playwright/web-first.ts": [
        ['import type { Locator } from "@playwright/test";'],
        [
          "function read(rows: Locator) { return rows.count(); }",
          "toHaveCount",
        ],
        ["await expect(rows).toHaveCount( 3 );"],
      ],
      "test/component-integration/components/coming-up.browser.test.tsx":
        LOCATOR_EXAMPLES,
      "test/support/parts/sample/selectors.ts": [
        [`root.${QUERY}("main");`],
        ['page.locator("main");'],
      ],
      "test/system/stable-reads.ts": actions,
      "playwright.config.ts": [
        [
          `defineConfig({ workers: "50%", ${sharedBudget} });`,
          "CPUs available to the process",
        ],
        [`defineConfig({ workers: workerCount, ${sharedBudget} });`],
        [`defineConfig({ ${testBudget} });`, budgetMessage],
        [
          `defineConfig({ ${testBudget}, expect: { timeout: 5000 } });`,
          budgetMessage,
        ],
        [
          `defineConfig({ timeout: 30000, expect: { ${testBudget} } });`,
          budgetMessage,
        ],
      ],
      "test/system/deadlines.spec.ts": [
        ["await expect(status).toBeVisible();"],
        ["await expect(page).toHaveURL(HOME_PATH);"],
        ["expect(settings).toEqual({ timeout: 1000 });"],
        [
          "await expect(page).toHaveURL(HOME_PATH, { timeout: 5000 });",
          "shared system test deadline",
        ],
        [
          "await expect(status).toBeVisible({ timeout: 5000 });",
          "shared system test deadline",
        ],
        [
          "await expect(body).not.toHaveText(text, { timeout: 1000 });",
          "shared system test deadline",
        ],
        [
          "await expect.poll(read, { timeout }).toBe(true);",
          "shared system test deadline",
        ],
        ["test.setTimeout(90000);", deadlineMessage],
        ["test.slow();", deadlineMessage],
        ['test[ "slow" ](wide);', deadlineMessage],
        ['test[ "setTimeout" ](90000);', deadlineMessage],
        [waitFor("setDefaultTimeout", "limit"), "shared system test deadline"],
      ],
      "test/component-integration/stable/deadline.spec.ts": [
        ["test.slow();", deadlineMessage],
        ['test("uses the shared deadline", () => {});'],
      ],
      "test/component-integration/stable-reads.browser.test.tsx":
        VITEST_EXAMPLES,
      "test/support/parts/sample/browser.ts": partExamples("browser"),
      "test/support/parts/sample/playwright.ts": partExamples("playwright"),
      "test/support/ordinary.mts": [
        [waitFor("waitForSelector", '"h1"'), "web-first assertion"],
        ["const { waitForLoadState } = page;", "web-first assertion"],
        ["service.reload();"],
        ["const { keyboard: keys } = page;"],
        ['keys.press("Tab");', "tabForward"],
      ],
      "test/support/stable/driver.ts": [
        ['const goal = "Home";'],
        [
          waitFor("waitForFunction", "() => document.title === goal"),
          BROWSER_SCOPE_MESSAGE,
        ],
        [
          waitFor(
            "waitForFunction",
            "(title) => document.title === title, goal",
          ),
        ],
        [waitFor("waitForSelector", '"h1"')],
        ["control.boundingBox();"],
      ],
      "test/acceptance/zotero-sync.spec.ts": [
        [
          'const sync = page.getByRole(...named("button", COPY.sync));',
          "syncZoteroList",
        ],
        [
          'await click(page.getByRole(...named("button", ZOTERO_COPY.list.sync)));',
          "syncZoteroList",
        ],
        [
          'await click(page.getByRole(...named("button", "Sync")));',
          "syncZoteroList",
        ],
        [
          'await expect(page.getByRole(...named("button", ZOTERO_COPY.list.sync))).toBeVisible();',
        ],
        ["await syncZoteroList(page);"],
      ],
    };
    for (const [file, examples] of Object.entries(samples)) {
      ensureScratchDirectory(join(app, dirname(file)));
      writeFileSync(
        join(app, file),
        examples.map(([source]) => source).join("\n"),
      );
    }
    const result = await subprocesses(task).run(
      join(ROOT, "node_modules/.bin/biome"),
      [
        "lint",
        "--only=plugin",
        "--reporter=json",
        "--max-diagnostics=none",
        ...Object.keys(samples),
      ],
      { cwd: app, allowFailure: true, signal },
    );
    expect(result.status, result.stderr).toBe(1);
    const { diagnostics } = REPORT.parse(JSON.parse(result.stdout));
    const expected = Object.entries(samples).flatMap(([file, examples]) =>
      examples.flatMap(([, verb], index) => {
        if (verb === undefined) {
          return [];
        }
        return [{ file, line: index + 1, verb }];
      }),
    );
    expect(diagnostics).toHaveLength(expected.length);
    for (const { file, line, verb } of expected) {
      const diagnostic = diagnostics.find(
        ({ location }) =>
          location.path.endsWith(file) && location.start.line === line,
      );
      expect(diagnostic?.message, `${file}:${line}`).toContain(verb);
    }
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
