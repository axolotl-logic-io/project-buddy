// The Node lanes and their subprocesses share these deadlines.
const REPOSITORY_TEST_TIMEOUT_MS = 5000;
const MIGRATION_UPGRADE_TEST_TIMEOUT_MS = 60_000;
const AUDIT_RUN_TIMEOUT_MS = 2_400_000;

// System actions and assertions share this budget. Under CPU contention,
// the account flows can take 30 s before the fresh sign-in even finishes.
const SYSTEM_TEST_TIMEOUT_MS = 60_000;

// Database-backed tests have reached 12.7 s under load, including cleanup.
const SERVER_TEST_TIMEOUT_MS = 40_000;

export {
  AUDIT_RUN_TIMEOUT_MS,
  MIGRATION_UPGRADE_TEST_TIMEOUT_MS,
  REPOSITORY_TEST_TIMEOUT_MS,
  SERVER_TEST_TIMEOUT_MS,
  SYSTEM_TEST_TIMEOUT_MS,
};
