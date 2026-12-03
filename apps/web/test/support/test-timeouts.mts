// The Node lanes and their subprocesses share these deadlines.
// Biome fixture tests have exceeded 5 s under controlled CPU contention.
const REPOSITORY_TEST_BUDGET = { name: "repository lane", timeout: 10_000 };
const MIGRATION_UPGRADE_TEST_TIMEOUT_MS = 60_000;
const LIGHTHOUSE_RUN_BUDGET = {
  name: "Playwright lighthouse",
  timeout: 2_400_000,
};

// System actions and assertions share this budget. Under CPU contention,
// the account flows can take 30 s before the fresh sign-in even finishes.
const SYSTEM_TEST_TIMEOUT_MS = 60_000;

// Database-backed tests have reached 12.7 s under load, including cleanup.
const SERVER_TEST_BUDGET = { name: "server lane", timeout: 40_000 };

export {
  LIGHTHOUSE_RUN_BUDGET,
  MIGRATION_UPGRADE_TEST_TIMEOUT_MS,
  REPOSITORY_TEST_BUDGET,
  SERVER_TEST_BUDGET,
  SYSTEM_TEST_TIMEOUT_MS,
};
