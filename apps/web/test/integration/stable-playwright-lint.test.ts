import { describe, expect, test } from "vitest";
import {
  checkLintFixture,
  type LintExample,
  type LintFixture,
} from "./lint/lint-fixtures.ts";

function waitFor(method: string, argument = ""): string {
  return `page.${method}(${argument});`;
}

const PLAYWRIGHT_IMPORT = 'import type { Page } from "@playwright/test";';
const BROWSER_IMPORT = 'import { page } from "vitest/browser";';

const VITEST_EXAMPLES: readonly LintExample[] = [
  [BROWSER_IMPORT],
  ["control.getBoundingClientRect();", "boxOf"],
  ["control?.getBoundingClientRect();", "boxOfNow"],
  ["await vi.waitFor(() => ready());", "waitForCondition"],
  ["await new Promise(requestAnimationFrame);", "nextRenderingUpdate"],
  ["window.requestAnimationFrame(frame);", "nextRenderingUpdate"],
  ["panel.getAnimations({ subtree: true });", "settled"],
  ["await document.fonts.ready;", "settled"],
  ["await userEvent.tab();", "tabForward"],
  ["new ClipboardEvent(type, init);", "pasteText"],
  ["await boxOf(control);"],
  ["boxOfNow(control);"],
  ["await expect.element(control).toBeVisible();"],
  ["await waitForCondition(name, painted, limit);"],
  ["await settled();"],
  ["await nextRenderingUpdate();"],
  ["animationsOf(panel);"],
  ["await tabForward();"],
  ['pasteText(field, "Buy flour", "<b>Buy flour</b>");'],
];

function partExamples(
  runner: "browser" | "playwright",
): readonly LintExample[] {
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

const LOCATOR_EXAMPLES: readonly LintExample[] = [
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

const WEB_FIRST_EXAMPLES: readonly LintExample[] = [
  ['import { test } from "../support/playwright/fixtures.ts";'],
  ["await page.textContent(selector);", "toHaveText"],
  ["await control.innerText();", "toHaveText"],
  ["await control.innerHTML();", "toHaveJSProperty"],
  ["await control.inputValue();", "toHaveValue"],
  ['await control.getAttribute("aria-label");', "toHaveAttribute"],
  ["const { count } = rows;", "toHaveCount"],
  ["const { count: readCount } = rows;", "toHaveCount"],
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
const BROWSER_SCOPE_EXAMPLES: readonly LintExample[] = [
  [PLAYWRIGHT_IMPORT],
  ['import { label as copy } from "./labels.ts";'],
  ['import type { Mode } from "./mode.ts";'],
  ['const title = "Home";'],
  ["page.evaluate(() => document.title === title);", BROWSER_SCOPE_MESSAGE],
  [
    "function readTitle() { return title; }\npage.evaluate(readTitle);",
    BROWSER_SCOPE_MESSAGE,
  ],
  [
    "const readLabel = () => copy;\nconst readLabelAlias = readLabel;\npage.evaluate(readLabelAlias);",
    BROWSER_SCOPE_MESSAGE,
  ],
  [
    'page.evaluate(() => { { const title = "Quests"; use(title); } return title; });',
    BROWSER_SCOPE_MESSAGE,
  ],
  [
    "function readDocumentTitle() { return document.title; }\npage.evaluate(readDocumentTitle);",
  ],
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
    '{ const path = "/library"; page.evaluate(() => location.pathname === path); }',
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

const BOX_METHOD = "boundingBox";
const TEST_BUDGET = "timeout: SYSTEM_TEST_TIMEOUT_MS";
const SHARED_BUDGET = `${TEST_BUDGET}, expect: { ${TEST_BUDGET} }`;
const BUDGET_MESSAGE = "both the system test and assertion timeouts";
const DEADLINE_MESSAGE =
  "Use the shared system test deadline for readiness waits.";
const WORKER_MESSAGE = "CPUs available to the process";
const WORKERS =
  "Math.max(1, Math.floor(availableParallelism() / CPUS_PER_WORKER))";
const CPU_IMPORT = 'import { availableParallelism } from "node:os";';

function configFixtures(): readonly LintFixture[] {
  const budgets: readonly LintExample[] = [
    [
      `export default defineConfig({ ${SHARED_BUDGET}, projects: [{ name: "webkit" }] });`,
    ],
    [
      `export default defineConfig({ ${SHARED_BUDGET}, projects: [{ name: "webkit", ${TEST_BUDGET} }] });`,
    ],
    [
      `export default defineConfig({ ${SHARED_BUDGET}, projects: [{ name: "webkit", timeout: 5000 }] });`,
      BUDGET_MESSAGE,
    ],
    [
      `const projects = [{ name: "webkit", timeout: 5000 }];\nexport default defineConfig({ ${SHARED_BUDGET}, projects });`,
      BUDGET_MESSAGE,
    ],
    [`export default defineConfig({ ${TEST_BUDGET} });`, BUDGET_MESSAGE],
    [
      `export default defineConfig({ ${TEST_BUDGET}, expect: { timeout: 5000 } });`,
      BUDGET_MESSAGE,
    ],
    [
      `export default defineConfig({ timeout: 30000, expect: { ${TEST_BUDGET} } });`,
      BUDGET_MESSAGE,
    ],
    [
      "const config: PlaywrightTestConfig = { timeout: 5000, expect: { timeout: 5000 } };\nexport default config;",
      BUDGET_MESSAGE,
    ],
    [
      `const config: PlaywrightTestConfig = { ${SHARED_BUDGET} };\nexport default config;`,
    ],
    [
      `export default defineConfig({ ${SHARED_BUDGET}, projects: [{ name: "webkit", expect: { timeout: 5000 } }] });`,
      BUDGET_MESSAGE,
    ],
    [
      `const config = { timeout: 5000, expect: { ${TEST_BUDGET} } };\nexport { config as default };`,
      BUDGET_MESSAGE,
    ],
    [`const config = { ${SHARED_BUDGET} };\nexport { config as default };`],
  ];
  const workers: readonly LintExample[] = [
    ['export default defineConfig({ workers: "50%" });', WORKER_MESSAGE],
    [
      'const workers = "50%";\nexport default defineConfig({ workers });',
      WORKER_MESSAGE,
    ],
    [`${CPU_IMPORT}\nexport default defineConfig({ workers: ${WORKERS} });`],
    [
      `${CPU_IMPORT}\nconst workerCount = ${WORKERS};\nexport default defineConfig({ workers: workerCount });`,
    ],
    ["export default defineConfig({ workers: 4 });", WORKER_MESSAGE],
    [
      `${CPU_IMPORT}\nconst workers = ${WORKERS};\nexport default defineConfig({ workers });`,
    ],
  ];
  return [
    {
      name: "the exported Playwright config and its projects use the shared deadlines",
      rules: ["playwright-system-budget"],
      samples: Object.fromEntries(
        budgets.map((example, index) => [
          `case-${index}/apps/web/playwright.config.ts`,
          [example],
        ]),
      ),
    },
    {
      name: "the exported Playwright worker count uses the available CPUs",
      rules: ["playwright-worker-count"],
      samples: Object.fromEntries(
        workers.map((example, index) => [
          `case-${index}/apps/web/playwright.config.ts`,
          [example],
        ]),
      ),
    },
  ];
}

const ACTIONS: readonly LintExample[] = [
  [PLAYWRIGHT_IMPORT],
  ["control.boundingBox();", "boxOf"],
  ["page?.boundingBox();", "boxOf"],
  ["control.boundingBox?.();", "boxOf"],
  [`page["${BOX_METHOD}"]();`, "boxOf"],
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

const fixtures: readonly LintFixture[] = [
  {
    name: "stable Playwright verbs redirect raw page and locator actions",
    rules: ["stable-playwright"],
    samples: {
      "test/example/stable-reads.ts": ACTIONS,
      "test/support/ordinary.mts": [
        [PLAYWRIGHT_IMPORT],
        [waitFor("waitForSelector", '"h1"'), "web-first assertion"],
        ["const { waitForLoadState } = page;", "web-first assertion"],
        ["service.reload();"],
        ["const { keyboard: keys } = page;"],
        ['keys.press("Tab");', "tabForward"],
      ],
    },
  },
  {
    name: "stable browser verbs redirect raw reads, tab navigation and pastes",
    rules: ["stable-browser"],
    samples: {
      "test/example/stable-reads.tsx": VITEST_EXAMPLES,
      "test/example/dom.test.ts": [
        ['import { test } from "vitest";'],
        ["control.getBoundingClientRect();"],
      ],
    },
  },
  {
    name: "locator lint requires unique and accessible locators",
    rules: ["unique-test-locators", "role-test-locators"],
    samples: {
      "test/example/date-lists.spec.ts": [
        [PLAYWRIGHT_IMPORT],
        ...LOCATOR_EXAMPLES,
      ],
      "test/example/coming-up.tsx": [[BROWSER_IMPORT], ...LOCATOR_EXAMPLES],
      "test/support/parts/sample/selectors.ts": [
        [`root.${QUERY}("main");`],
        ['page.locator("main");'],
      ],
    },
  },
  {
    name: "part kits import the stable verbs",
    rules: ["stable-parts"],
    samples: {
      "test/support/parts/sample/browser.ts": partExamples("browser"),
      "test/support/parts/sample/playwright.ts": partExamples("playwright"),
    },
  },
  {
    name: "Playwright reads use web-first assertions",
    rules: ["playwright-web-first"],
    samples: {
      "test/lighthouse/web-first.spec.ts": WEB_FIRST_EXAMPLES,
      "test/example/ordinary.ts": [
        ['import { test } from "./fixtures.ts";'],
        ["store.count();"],
      ],
      "test/example/browser.ts": [
        ['import type { Locator } from "vitest/browser";'],
        [
          'function read(locator: Locator) { return locator.getAttribute("title"); }',
        ],
      ],
      "test/support/playwright/web-first.ts": [
        ['import type { Locator } from "@playwright/test";'],
        [
          "function read(rows: Locator) { return rows.count(); }",
          "toHaveCount",
        ],
        ["await expect(rows).toHaveCount( 3 );"],
      ],
      "test/support/parts/navigation/playwright.ts": [
        ['import type { Locator } from "./types.ts";'],
        [
          'function read(locator: Locator) { return locator.getAttribute("class"); }',
          "toHaveAttribute",
        ],
        ['await control.evaluate((node) => node.getAttribute("class"));'],
      ],
      "test/support/parts/navigation/types.ts": [
        ['export type { Locator } from "@playwright/test";'],
      ],
    },
  },
  {
    name: "Playwright browser callbacks receive values as arguments",
    rules: ["playwright-browser-references", "stable-playwright"],
    samples: {
      "test/lighthouse/browser-scope.spec.ts": BROWSER_SCOPE_EXAMPLES,
      "test/example/ordinary.ts": [
        ['const value = "Home";'],
        ["parser.evaluate(() => value);"],
      ],
      "test/support/stable/playwright.ts": [
        [PLAYWRIGHT_IMPORT],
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
    },
  },
  {
    name: "system and stable verbs tests use the shared deadlines",
    rules: ["playwright-test-deadline", "system-test-deadline"],
    samples: {
      "test/lighthouse/deadlines.spec.ts": [
        ['import { expect, test } from "@playwright/test";'],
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
        [
          'const shorter = { timeout: 5000 };\nawait expect(page).toHaveURL("/home", shorter);',
          DEADLINE_MESSAGE,
        ],
        [
          "function check() { const options = { timeout: 5000 }; const alias = options; return expect(status).toBeVisible(alias); }",
          DEADLINE_MESSAGE,
        ],
        [
          'const shared = { timeout: 5000 };\nawait expect(page).toHaveURL("/home", { ...shared });',
          DEADLINE_MESSAGE,
        ],
        [
          'const screenshot = { animations: "disabled" };\nawait expect(page).toHaveScreenshot(screenshot);',
        ],
        [
          'import { test as scenario } from "../support/playwright/fixtures.ts";',
        ],
        ["scenario.setTimeout(5000);", DEADLINE_MESSAGE],
        ["test.setTimeout(90000);", DEADLINE_MESSAGE],
        ["test.slow();", DEADLINE_MESSAGE],
        ['test[ "slow" ](wide);', DEADLINE_MESSAGE],
        ['test[ "setTimeout" ](90000);', DEADLINE_MESSAGE],
        [waitFor("setDefaultTimeout", "limit"), "shared system test deadline"],
      ],
      "test/support/stable/playwright.ts": [
        [PLAYWRIGHT_IMPORT],
        [
          'const options = { timeout: 5000 };\nawait expect(page).toHaveURL("/home", options);',
          DEADLINE_MESSAGE,
        ],
      ],
      "test/example/deadline.spec.ts": [
        ['import { test } from "../support/playwright/request-fixtures.ts";'],
        ["test.slow();", DEADLINE_MESSAGE],
        ['test("uses the shared deadline", () => {});'],
      ],
      "test/example/deadline.test.ts": [
        ['import { expect, test } from "vitest";'],
        ["test.slow();"],
        ["await expect(status).toBeVisible({ timeout: 5000 });"],
      ],
    },
  },
  {
    name: "tests open extra browser contexts through the newDevice fixture",
    rules: ["system-test-devices"],
    samples: {
      "test/lighthouse/devices.spec.ts": [
        ["await browser.newContext();", "through newDevice"],
        ["await browser.newPage();", "through newDevice"],
        ["await newDevice();"],
      ],
      "test/example/devices.ts": [
        ["await browser.newContext();", "through newDevice"],
      ],
      "test/support/playwright/fixtures.ts": [["await browser.newContext();"]],
    },
  },
  {
    name: "Zotero list tests wait for the sync reply through the part kit",
    rules: ["zotero-sync"],
    samples: {
      "test/example/zotero-sync.spec.ts": [
        [PLAYWRIGHT_IMPORT],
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
    },
  },
  ...configFixtures(),
];

describe("stable interaction lint rules", () => {
  test.for(fixtures)("$name", async (fixture, { signal }) => {
    await expect(checkLintFixture(fixture, signal)).resolves.toStrictEqual([]);
  });
});
