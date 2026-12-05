import { defineConfig } from "vitest/config";
import {
  QUARANTINE_TAG,
  vitestTagsFilter,
} from "./scripts/test-env/quarantine.mts";
import { suiteEnvironment } from "./scripts/test-env/suite-environment.ts";
import { SERVER_TEST_BUDGET } from "./test/support/test-timeouts.mts";
import { MOCK_ISOLATION } from "./vitest.mock-isolation.mts";

// The server tests (test/component-integration/**/*.server.test.ts): Vitest in Node against this
// branch's server test database, with real users and sessions from the kit
// in test/*/test-database/. The global setup empties and migrates the
// database before the first file runs.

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
    include: ["test/component-integration/**/*.server.test.ts"],
    env: suiteEnvironment("server"),
    setupFiles: ["./vitest.server-setup.ts"],
    // Reset the database and start one fake Zotero for the run.
    globalSetup: [
      "./vitest.server-reset.ts",
      "./test/support/zotero/fake-zotero-global-setup.ts",
    ],
    maxWorkers: SERVER_TEST_FILES_AT_ONCE,
    testTimeout: SERVER_TEST_BUDGET.timeout,
    hookTimeout: SERVER_TEST_BUDGET.timeout,
  },
});
