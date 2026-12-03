// Node commands read their settings at the point of use. The environment can
// change while a test suite prepares its workers.
import { env } from "node:process";

const QUARANTINE_MODES = ["run", "skip", "only", "ci"] as const;
const TCP_PORT = /^\d+$/u;
const MAX_TCP_PORT = 65_535;

type QuarantineSetting = (typeof QUARANTINE_MODES)[number];

const TEXT_SETTINGS = {
  systemRunId: "BUDDY_PLAYWRIGHT_RUN_ID",
  buddySystemTestOrigin: "BUDDY_SYSTEM_TEST_ORIGIN",
  counterTestExit: "counterTestExit",
  counterTestRecord: "counterTestRecord",
  counterTestReply: "counterTestReply",
  databaseUrl: "DATABASE_URL",
  emailTransport: "EMAIL_TRANSPORT",
  githubApiUrl: "GITHUB_API_URL",
  githubBaseRef: "GITHUB_BASE_REF",
  githubEventName: "GITHUB_EVENT_NAME",
  githubOutput: "GITHUB_OUTPUT",
  githubRefName: "GITHUB_REF_NAME",
  githubRepository: "GITHUB_REPOSITORY",
  githubStepSummary: "GITHUB_STEP_SUMMARY",
  githubToken: "GITHUB_TOKEN",
  nodeExtraCaCerts: "NODE_EXTRA_CA_CERTS",
  path: "PATH",
  allWebKit: "PB_PLAYWRIGHT_ALL_WEBKIT_TESTS",
  evidenceDir: "PB_USE_CASE_EVIDENCE_DIR",
  evidenceLane: "PB_USE_CASE_LANE",
  piCodingAgentDir: "PI_CODING_AGENT_DIR",
  productionDatabaseIsolated: "PRODUCTION_DATABASE_ISOLATED",
  projectBuddyOpsDir: "PROJECT_BUDDY_OPS_DIR",
  projectBuddyUrl: "PROJECT_BUDDY_URL",
  stressVitestReport: "STRESS_VITEST_REPORT",
} as const;

function processSetting(
  setting: keyof typeof TEXT_SETTINGS,
): string | undefined {
  const name = TEXT_SETTINGS[setting];
  const value: unknown = env[name];
  if (value === undefined || typeof value === "string") {
    return value;
  }
  throw new TypeError(`Expected ${name} to be text`);
}

function developmentPortSetting(): string | undefined {
  const { PORT } = env;
  if (PORT === undefined || PORT === "") {
    return undefined;
  }
  if (!TCP_PORT.test(PORT) || Number(PORT) > MAX_TCP_PORT) {
    throw new Error("PORT must be a decimal TCP port");
  }
  return PORT;
}

function quarantineSetting(): QuarantineSetting | undefined {
  const { PB_QUARANTINE } = env;
  if (PB_QUARANTINE === undefined || PB_QUARANTINE === "") {
    return undefined;
  }
  const mode = QUARANTINE_MODES.find(
    (candidate) => candidate === PB_QUARANTINE,
  );
  if (mode === undefined) {
    throw new Error(
      `PB_QUARANTINE must be run, skip, only or ci, not ${JSON.stringify(PB_QUARANTINE)}`,
    );
  }
  return mode;
}

// Copy all OS settings when a child or a configuration reader needs to inherit
// them, including settings the command itself never reads.
function inheritedEnvironment(): NodeJS.ProcessEnv {
  return { ...env };
}

// Apply settings before the runner loads modules and launches workers.
function updateProcessEnvironment(settings: Record<string, string>): void {
  Object.assign(env, settings);
}

export {
  developmentPortSetting,
  inheritedEnvironment,
  processSetting,
  quarantineSetting,
  updateProcessEnvironment,
};
