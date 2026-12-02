// The Node lanes and their subprocesses share these deadlines.
const REPOSITORY_TEST_BUDGET = { name: "repository lane", timeout: 5000 };
const MIGRATION_UPGRADE_TEST_TIMEOUT_MS = 60_000;
const AUDIT_RUN_BUDGET = { name: "Playwright audit", timeout: 2_400_000 };

// Database-backed tests have reached 12.7 s under load, including cleanup.
const SERVER_TEST_BUDGET = { name: "server lane", timeout: 40_000 };

export {
  AUDIT_RUN_BUDGET,
  MIGRATION_UPGRADE_TEST_TIMEOUT_MS,
  REPOSITORY_TEST_BUDGET,
  SERVER_TEST_BUDGET,
};
