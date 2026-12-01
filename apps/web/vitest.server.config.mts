import { defineConfig } from "vitest/config";
import {
  QUARANTINE_TAG,
  vitestTagsFilter,
} from "./scripts/test-env/quarantine.mts";
import { suiteEnvironment } from "./scripts/test-env/suite-environment.ts";
import { MOCK_ISOLATION } from "./vitest.mock-isolation.mts";

// The server tests (test/**/*.server.test.ts): Vitest in Node against this
// branch's server test database, with real users and sessions from the kit
// in test/*/test-database/. The global setup empties and migrates the
// database before the first file runs.

// The longest a server test, or a hook such as the setup file's afterEach
// cleanup, may take: their database round trips,
// which have no event to wait for in place of this clock. The worst test
// measured took 12 742 ms, its afterEach cleanup included, at 1-minute load
// averages of 38-50 on 10 cores (other suites running beside it, plus one
// busy loop per core); this is about 3 times that (web-tests-under-load). It
// is here so a busy machine fails no test on timing (flakes-are-failures),
// not as a budget for slow tests.
const SERVER_TEST_TIMEOUT_MS = 40_000;

// Bound concurrent server-test files on the shared local PostgreSQL server.
// Keep the existing concurrency while changing the database transport.
const SERVER_TEST_FILES_AT_ONCE = 3;

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    ...MOCK_ISOLATION,
    name: "server",
    // A flaky test that test/quarantine.mts lists with its open issue. Run,
    // skip or run only those (scripts/test-env/quarantine.mts).
    tags: [{ name: QUARANTINE_TAG }],
    ...vitestTagsFilter(),
    environment: "node",
    include: ["test/**/*.server.test.ts"],
    env: suiteEnvironment("server"),
    setupFiles: ["./vitest.server-setup.ts"],
    // Reset the database and start one fake Zotero for the run.
    globalSetup: [
      "./vitest.server-reset.ts",
      "./test/support/zotero/fake-zotero-global-setup.ts",
    ],
    maxWorkers: SERVER_TEST_FILES_AT_ONCE,
    testTimeout: SERVER_TEST_TIMEOUT_MS,
    hookTimeout: SERVER_TEST_TIMEOUT_MS,
  },
});
