// System and acceptance tests share a built site and test database.
// Playwright helper tests exercise intercepted pages in the same engines.
import { availableParallelism } from "node:os";
import {
  defineConfig,
  devices,
  type PlaywrightTestConfig,
  type ReporterDescription,
} from "@playwright/test";
import { processSetting } from "../../scripts/node-environment.ts";
import { playwrightFilter } from "./scripts/test-env/quarantine.mts";
import {
  applySuiteEnvironment,
  isBrowserStressRun,
  playwrightRunId,
  playwrightSiteOrigin,
} from "./scripts/test-env/suite-environment.ts";
import { testRequestHeaders } from "./scripts/test-env/test-http.mts";
import { cpuRenderingEnvironment } from "./scripts/test-env/webkit-cpu-rendering.mts";
import {
  emailFromAddressEnvironment,
  isContinuousIntegration,
  readEmailFromAddress,
} from "./src/env.ts";
import { SYSTEM_TEST_TIMEOUT_MS } from "./test/support/test-timeouts.mts";

const CPUS_PER_WORKER = 2;
const SERVER_START_TIMEOUT_MS = 180_000;
const ALL_TESTS = /.*/u;
const WEBKIT_TESTS = /@webkit/u;
const SYSTEM_SPECS = "system/**/*.spec.ts";
const ACCEPTANCE_SPECS = "acceptance/**/*.spec.ts";
const TEST_FILES = {
  system: [SYSTEM_SPECS],
  acceptance: [ACCEPTANCE_SPECS],
  "built-site": [SYSTEM_SPECS, ACCEPTANCE_SPECS],
  "playwright-helpers": ["component-integration/stable/*.spec.ts"],
};

function testFiles(): string[] {
  const suite = processSetting("playwrightSuite");
  switch (suite) {
    case "system":
    case "acceptance":
    case "playwright-helpers":
    case "built-site":
      return TEST_FILES[suite];
    case undefined:
      return TEST_FILES["built-site"];
    default:
      throw new Error(`Unknown Playwright suite: ${suite}`);
  }
}

const helperTests = processSetting("playwrightSuite") === "playwright-helpers";
// Playwright clears test output before starting web servers and replaces
// HTML output when writing the report. Both directories belong to this run.
const runId = playwrightRunId();
const runDirectory = `playwright-runs/${runId}`;

interface RunSettings {
  forbidOnly: boolean;
  reporter: ReporterDescription[];
}

const CI_RUN: RunSettings = {
  forbidOnly: true,
  // Annotations on the PR, and an HTML report with each failure's trace,
  // which the CI workflow uploads when the run fails. Neither prints the
  // web servers' output, so the last reporter puts it in the job's log.
  reporter: [
    ["github"],
    ["html", { open: "never", outputFolder: `${runDirectory}/report` }],
    ["json", { outputFile: `${runDirectory}/timings.json` }],
    ["./scripts/test-env/playwright-server-output.ts"],
  ],
};

const LOCAL_RUN: RunSettings = {
  forbidOnly: false,
  reporter: [["list"]],
};

function runSettings(): RunSettings {
  if (isContinuousIntegration()) {
    return CI_RUN;
  }
  return LOCAL_RUN;
}

// The runner, its workers and the web server all use the system suite's
// database and email outbox.
if (!helperTests) {
  applySuiteEnvironment("system", runId);
}

const run = runSettings();
function webkitFilter(): ReturnType<typeof playwrightFilter> {
  if (helperTests) {
    return { grep: WEBKIT_TESTS };
  }
  // A manual stress run already selects one exact file and one browser.
  if (isBrowserStressRun()) {
    return playwrightFilter();
  }
  return playwrightFilter(WEBKIT_TESTS);
}

// Playwright captures both values before launching its workers. Node reads
// the extra CA file when each worker starts.
const OWN_SERVER_LISTENING =
  /BUDDY_SYSTEM_TEST_ORIGIN=(?<buddy_system_test_origin>https:\/\/localhost:\d+) NODE_EXTRA_CA_CERTS=(?<node_extra_ca_certs>[^\n]+)\n/u;
const FAKE_ZOTERO_LISTENING =
  /ZOTERO_API_ORIGIN=(?<zotero_api_origin>\S+) ZOTERO_OAUTH_ORIGIN=(?<zotero_oauth_origin>\S+)/u;
// Start the same servers for system tests and Lighthouse runs. Only the site's
// startup command takes the --lighthouse flag.
function testWebServers(
  lighthouse = false,
): NonNullable<PlaywrightTestConfig["webServer"]> {
  // Give the web server the sender that the runner expects on test emails.
  const serverEmailEnvironment = emailFromAddressEnvironment(
    readEmailFromAddress(),
  );
  const command = ["bash scripts/test-env/start-system-server.sh"];
  if (lighthouse) {
    command.push("--lighthouse");
  }
  return [
    // The fake Zotero (test/support/zotero/fake-zotero.ts) starts first.
    // Playwright copies its origin from the line it prints into
    // ZOTERO_API_ORIGIN and ZOTERO_OAUTH_ORIGIN, which the site's server
    // below and the tests then read.
    {
      command:
        "node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON test/support/zotero/serve-fake-zotero.ts",
      wait: { stdout: FAKE_ZOTERO_LISTENING },
      stdout: "pipe",
      stderr: "pipe",
      reuseExistingServer: false,
      timeout: SERVER_START_TIMEOUT_MS,
    },
    {
      command: command.join(" "),
      wait: { stdout: OWN_SERVER_LISTENING },
      // Read the port from the server that actually bound it. Never use URL
      // health as readiness: this process must bind successfully.
      stdout: "pipe",
      stderr: "pipe",
      reuseExistingServer: false,
      timeout: SERVER_START_TIMEOUT_MS,
      env: serverEmailEnvironment,
    },
  ];
}

function defaultEngineFilter(): ReturnType<typeof playwrightFilter> {
  if (helperTests) {
    return {};
  }
  return playwrightFilter();
}

// Chromium and Firefox run the whole suite.
const wholeSuite = defaultEngineFilter();

function suiteBaseUrl(): string | undefined {
  if (helperTests) {
    return "https://playwright-helpers.test";
  }
  return playwrightSiteOrigin();
}

function suiteWebServers(): NonNullable<PlaywrightTestConfig["webServer"]> {
  if (helperTests) {
    return [];
  }
  return testWebServers();
}
const webkit = webkitFilter();

export default defineConfig({
  testDir: "./test",
  testMatch: testFiles(),
  outputDir: `${runDirectory}/results`,
  fullyParallel: true,
  forbidOnly: run.forbidOnly,
  // No run retries a failed test, in CI or locally: a test that passes only
  // on a retry is a flake, and a flake is a failure (flakes-are-failures).
  retries: 0,
  reporter: [
    ...run.reporter,
    ["./scripts/test-env/playwright-failures.ts"],
    // One TIME line: the web servers' start, then the tests' run.
    ["./scripts/test-env/playwright-durations.ts", { slowest: 0 }],
  ],
  // Playwright resolves percentages against all OS CPUs. Size the pool
  // against the CPUs this process can use, including a stress runner's CPU set.
  workers: Math.max(1, Math.floor(availableParallelism() / CPUS_PER_WORKER)),
  timeout: SYSTEM_TEST_TIMEOUT_MS,
  // A web-first assertion can use the rest of the test's budget.
  expect: { timeout: SYSTEM_TEST_TIMEOUT_MS },
  use: {
    baseURL: suiteBaseUrl(),
    extraHTTPHeaders: testRequestHeaders(runId),
    // Every run keeps a failing test's trace, in its run's results.
    trace: "retain-on-failure",
  },
  // Each project runs, skips or runs only the tests tagged @quarantined,
  // which test/quarantine.mts lists (scripts/test-env/quarantine.mts).
  projects: [
    {
      name: "chromium",
      grep: wholeSuite.grep ?? ALL_TESTS,
      grepInvert: wholeSuite.grepInvert ?? [],
      use: { ...devices["Desktop Chrome"] },
    },
    // Only the tests tagged @webkit run in WebKit too: Back and Forward,
    // the router cache, Server Action redirects, and forms and cookies
    // without JavaScript, which differ between engines. Tag a test @webkit
    // to add it here; the rest of the suite runs in Chromium and Firefox.
    // WebKit paints on the CPU, so a click on Linux doesn't wait seconds for
    // the page to paint (scripts/test-env/webkit-cpu-rendering.mts, #1275).
    {
      name: "webkit",
      grep: webkit.grep ?? ALL_TESTS,
      grepInvert: webkit.grepInvert ?? [],
      use: {
        ...devices["Desktop Safari"],
        ignoreHTTPSErrors: true,
        launchOptions: { env: cpuRenderingEnvironment() },
      },
    },
    // Firefox runs the whole suite, as Chromium does: it is the Kindle's
    // only browser (apps/kindle/). Like WebKit, it accepts the run's
    // certificate through Playwright's project setting.
    {
      name: "firefox",
      grep: wholeSuite.grep ?? ALL_TESTS,
      grepInvert: wholeSuite.grepInvert ?? [],
      use: { ...devices["Desktop Firefox"], ignoreHTTPSErrors: true },
    },
  ],
  webServer: suiteWebServers(),
});

export { testWebServers };
