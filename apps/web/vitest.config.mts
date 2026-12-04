import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { PlaywrightProviderOptions } from "@vitest/browser-playwright";
import {
  configDefaults,
  defineConfig,
  type TestProjectInlineConfiguration,
} from "vitest/config";
import type { BrowserCommandContext, BrowserInstanceOption } from "vitest/node";
import { browserServerGate } from "./scripts/test-env/browser-server-gate.mts";
import {
  QUARANTINE_TAG,
  vitestTagsFilter,
} from "./scripts/test-env/quarantine.mts";
import { testRequestHeaders } from "./scripts/test-env/test-http.mts";
import { materialPixels } from "./test/component-integration/components/appearance-material-test-kit.mts";
import { serveAppearancePreference } from "./test/component-integration/components/appearance-preference-test-kit.mts";
import { REPOSITORY_TEST_BUDGET } from "./test/support/test-timeouts.mts";
import { prebundledBrowserDeps } from "./vitest.browser-deps.mts";
import {
  playwrightProvider,
  sharesBrowserWithNewPage,
} from "./vitest.browser-provider.mts";
import { servedSyntaxCheck } from "./vitest.browser-syntax.mts";
import { MOCK_ISOLATION } from "./vitest.mock-isolation.mts";

// Keep source CSS for the repository guards and the browser integrations.
const SRC_CSS = { include: [/\/src\/.+\.css/u] };
const BROWSER_TESTS = "test/**/*.browser.test.tsx";
// Tests against the test database, which vitest.server.config.mts runs.
const SERVER_TESTS = "test/**/*.server.test.ts";
// These six cheap in-process Vite guards run in the fast default too.
const VITE_INTEGRATION_TESTS = [
  "test/component-integration/vitest.browser-deps.test.mts",
  "test/component-integration/vitest.browser-syntax.test.mts",
];
// Browser tests that need the browser's time zone, run by a browser-<zone>
// project for each of ZONES rather than in the machine's zone.
const ZONED_BROWSER_TESTS = "test/**/*.zoned.browser.test.tsx";
// Browser tests that need a touch screen, such as the phone checks, run by
// the browser-touch project, whose pages have touch on (hasTouch). Touch
// can't be turned on per test. isMobile stays off: Vitest renders the test
// in an iframe, so it would scale the runner's page, not the page under test.
const TOUCH_BROWSER_TESTS = "test/**/*.touch.browser.test.tsx";

// The zones the zoned browser tests run in, each with a locale used there:
// two zones on either side of UTC, where the server renders times, so the
// browser's zone is told apart from the server's and from the machine's.
const ZONES = [
  { timezoneId: "America/New_York", locale: "en-US" },
  { timezoneId: "Asia/Tokyo", locale: "ja-JP" },
] as const;

// Switches the system color scheme the page under test sees
// (test/component-integration/browser-test-kit.ts declares it for the tests).
async function emulateColorScheme(
  context: BrowserCommandContext,
  colorScheme: "light" | "dark",
): Promise<void> {
  await context.page.emulateMedia({ colorScheme });
}

async function reduceMotion(
  context: BrowserCommandContext,
  enabled = true,
): Promise<void> {
  let reducedMotion: "reduce" | "no-preference" = "reduce";
  if (!enabled) {
    reducedMotion = "no-preference";
  }
  await context.page.emulateMedia({ reducedMotion });
}

// Real touch input for a locator supplied by a browser test.
async function tap(
  context: BrowserCommandContext,
  selector: string,
): Promise<void> {
  await context.iframe.locator(selector).tap();
}

const WHEEL_UP_PIXELS = -400;

// Deliver wheel input through the browser, including its native default scroll.
async function wheelUp(context: BrowserCommandContext): Promise<void> {
  const frame = await context.page.locator("iframe[data-vitest]").boundingBox();
  if (frame === null) {
    throw new Error("The browser test iframe is not visible");
  }
  // Hovering a locator scrolls it into view. Move within the visible iframe.
  await context.page.mouse.move(
    frame.x + frame.width / 2,
    frame.y + frame.height / 2,
  );
  await context.page.mouse.wheel(0, WHEEL_UP_PIXELS);
}

// How many test files each browser runs at once, per browser project. Every
// action a test takes (a click, a hover, a key) waits on the page's frames,
// and pages that start together starve each other's: with Vitest's default
// of one file per core but one, 9 pages per browser, the theme picker's
// first tests, which start in that first batch, took up to 3.4 s, and
// failed the 15 s test timeout when the machine was about 4 times busier
// (#351's verify). With 2 the slowest browser test took 0.9-1.1 s, the
// browser projects alone took the same 24 s as with 9, since their longest
// file sets the wall time, and the whole run about 8 s longer
// (flakes-are-failures, web-tests-under-load).
const BROWSER_FILES_AT_ONCE = 2;

// Every browser project runs each of its tests in Chromium, WebKit and
// Firefox. Firefox is the Kindle's only browser (apps/kindle/). Each project
// gets objects of its own, since Vitest names an instance by writing to it.
function browserInstances(): BrowserInstanceOption[] {
  return [
    { browser: "chromium" },
    { browser: "webkit" },
    { browser: "firefox" },
  ];
}

// The browser projects run one after another, after the Node projects in
// the opt-in broad suite, so only one project's three browsers run at once
// rather than all four projects' twelve.
const BROWSER_GROUP_ORDERS = {
  browser: 1,
  "browser-America/New_York": 2,
  "browser-Asia/Tokyo": 3,
  "browser-touch": 4,
} as const;

type BrowserProjectName = keyof typeof BROWSER_GROUP_ORDERS;

// The site's stylesheet and Next's client code, for every browser project.
// The site's Markdown is styled by Tailwind utilities generated from
// globals.css; Next builds them with @tailwindcss/turbopack. Next's client
// code, such as next/link, reads process.env, which only Node defines. Vite
// still replaces process.env.NODE_ENV. prebundledBrowserDeps fixes the
// dependencies Vite pre-bundles, so none is optimized mid-run.
// servedSyntaxCheck logs where a module served to the browser doesn't parse,
// so a test file that fails to import with a SyntaxError names the module
// and the position in its transformed code (#386).
const browserRun = crypto.randomUUID();
const browserHeaders = testRequestHeaders(browserRun);
const BROWSER_API = { port: 0, host: "127.0.0.1" };
const BROWSER_PROJECT = {
  // Wait for Vitest to substitute Server Action mocks before following imports.
  server: { preTransformRequests: false },
  plugins: [
    browserServerGate(browserRun),
    tailwindcss(),
    prebundledBrowserDeps(),
    servedSyntaxCheck(),
  ],
  define: { "process.env": "{}" },
};

function browserProvider(
  options: NonNullable<PlaywrightProviderOptions["contextOptions"]> = {},
): ReturnType<typeof playwrightProvider> {
  const contextOptions = { ...options };
  contextOptions.extraHTTPHeaders = browserHeaders;
  return playwrightProvider({ contextOptions });
}

// A browser project whose pages are opened with the given context options.
function contextBrowserProject(
  name: BrowserProjectName,
  include: string,
  contextOptions: NonNullable<PlaywrightProviderOptions["contextOptions"]>,
): TestProjectInlineConfiguration {
  return {
    ...BROWSER_PROJECT,
    test: {
      name,
      api: BROWSER_API,
      include: [include],
      setupFiles: ["./vitest.browser-setup.ts"],
      css: SRC_CSS,
      maxWorkers: BROWSER_FILES_AT_ONCE,
      sequence: { groupOrder: BROWSER_GROUP_ORDERS[name] },
      browser: {
        enabled: true,
        headless: true,
        provider: browserProvider(contextOptions),
        instances: browserInstances(),
        commands: {
          emulateColorScheme,
          reduceMotion,
          wheelUp,
          tap,
          materialPixels,
          serveAppearancePreference,
          sharesBrowserWithNewPage,
        },
      },
    },
  };
}

// A browser project for the zoned browser tests in zone.
function zonedBrowserProject({
  timezoneId,
  locale,
}: (typeof ZONES)[number]): TestProjectInlineConfiguration {
  return contextBrowserProject(`browser-${timezoneId}`, ZONED_BROWSER_TESTS, {
    timezoneId,
    locale,
  });
}

// Projects inherit these root options; arrays such as setupFiles would be
// concatenated, so each project sets its own.
export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    ...MOCK_ISOLATION,
    tags: [
      { name: "discoverability" },
      { name: "keyboard-focus" },
      { name: "feedback-recovery" },
      { name: "product-outcome" },
      { name: "navigation-context" },
      { name: "visual-pointer" },
      // A flaky test that test/quarantine.mts lists with its open issue.
      { name: QUARANTINE_TAG },
    ],
    // Run, skip or run only the quarantined tests (scripts/test-env/quarantine.mts).
    ...vitestTagsFilter(),
    projects: [
      {
        test: {
          name: "repository",
          testTimeout: REPOSITORY_TEST_BUDGET.timeout,
          environment: "node",
          // Discover Node filesystem guards anywhere, including .mts files.
          // Cheap Vite guards have their own project, also run by test:repository.
          include: ["**/*.test.{ts,mts}"],
          css: SRC_CSS,
          // Playwright owns test/system/ and test/acceptance/; their specs
          // cannot run under Vitest. The
          // browser projects run the browser tests (test:browser), and
          // vitest.server.config.mts the server tests (test:server).
          exclude: [
            ...configDefaults.exclude,
            "test/system/**",
            "test/acceptance/**",
            BROWSER_TESTS,
            SERVER_TESTS,
            "test/component-integration/scripts/db/migration-upgrade.test.ts",
            ...VITE_INTEGRATION_TESTS,
          ],
        },
      },
      {
        test: {
          name: "vite-integration",
          testTimeout: REPOSITORY_TEST_BUDGET.timeout,
          environment: "node",
          include: VITE_INTEGRATION_TESTS,
        },
      },
      {
        ...BROWSER_PROJECT,
        test: {
          name: "browser",
          api: BROWSER_API,
          include: [BROWSER_TESTS],
          // The browser-<zone> and browser-touch projects run these.
          exclude: [
            ...configDefaults.exclude,
            ZONED_BROWSER_TESTS,
            TOUCH_BROWSER_TESTS,
          ],
          setupFiles: ["./vitest.browser-setup.ts"],
          css: SRC_CSS,
          maxWorkers: BROWSER_FILES_AT_ONCE,
          sequence: { groupOrder: BROWSER_GROUP_ORDERS.browser },
          browser: {
            enabled: true,
            headless: true,
            provider: browserProvider(),
            instances: browserInstances(),
            commands: {
              emulateColorScheme,
              reduceMotion,
              wheelUp,
              tap,
              materialPixels,
              serveAppearancePreference,
              sharesBrowserWithNewPage,
            },
          },
        },
      },
      ...ZONES.map(zonedBrowserProject),
      contextBrowserProject("browser-touch", TOUCH_BROWSER_TESTS, {
        hasTouch: true,
      }),
    ],
  },
});
