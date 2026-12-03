// Git metadata is local. Bound even a stalled checkout or network filesystem.
const GIT_METADATA_BUDGET = { name: "Git metadata", timeout: 10_000 };

// These commands run in the networked CI lane, where a cold runner can be slow.
const SCHEMA_CHECK_BUDGET = { name: "schema lint", timeout: 60_000 };
const BRANCH_PROTECTION_BUDGET = { name: "branch protection", timeout: 60_000 };

// Process identity is checked before trying to stop a development server.
const PROCESS_INFO_BUDGET = {
  name: "development server identity",
  timeout: 10_000,
};

export {
  BRANCH_PROTECTION_BUDGET,
  GIT_METADATA_BUDGET,
  PROCESS_INFO_BUDGET,
  SCHEMA_CHECK_BUDGET,
};
