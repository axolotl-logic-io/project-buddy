// The settings the server and system test suites run with. Their configs
// (vitest.server.config.mts, playwright.config.ts) apply them over the
// inherited environment, so no settings file is needed and a shell's
// DATABASE_URL or a real email setting never reaches a test.
//
// Each suite has a database of its own (scripts/db/database-names.ts), so
// the two run at once. Each run's outbox stays outside runner-managed output.
// Both talk to the run's fake Zotero (test/support/zotero/fake-zotero.ts) as
// the client it knows.

import process from "node:process";
import {
  processSetting,
  updateProcessEnvironment,
} from "../../../../scripts/node-environment.ts";
import { fakeZoteroClientEnvironment } from "../../test/support/zotero/fake-zotero-client.ts";
import { localDatabase } from "../db/database-names.ts";

type Suite = "server" | "system";
type SuiteEnvironment = Record<
  "DATABASE_URL" | "EMAIL_TRANSPORT" | "EMAIL_OUTBOX_DIR" | "SESSION_SECRET",
  string
>;

// Signs the tests' session cookies only; nothing outside a test trusts it.
const TEST_SESSION_SECRET = "test-only-session-secret-not-for-any-real-site";

function suiteEnvironment(
  suite: Suite,
  runId: string = crypto.randomUUID(),
): SuiteEnvironment {
  return {
    DATABASE_URL: localDatabase(suite).url,
    EMAIL_TRANSPORT: "outbox",
    EMAIL_OUTBOX_DIR: `test-email-outbox/${suite}/${runId}`,
    SESSION_SECRET: TEST_SESSION_SECRET,
    ...fakeZoteroClientEnvironment(),
  };
}

// Applies suite's settings to this process, and so to the processes it
// starts, such as Playwright's workers and web server.
function applySuiteEnvironment(suite: Suite, runId: string): void {
  updateProcessEnvironment(suiteEnvironment(suite, runId));
}

// Playwright reloads the config in forked workers. They write to the
// runner's directory, while a new runner always claims a new directory.
function playwrightRunId(): string {
  const inherited = processSetting("systemRunId");
  if (process.send !== undefined && inherited?.startsWith(`${process.ppid}-`)) {
    return inherited;
  }
  const id = `${process.pid}-${crypto.randomUUID()}`;
  updateProcessEnvironment({ BUDDY_PLAYWRIGHT_RUN_ID: id });
  return id;
}

function isBrowserStressRun(): boolean {
  const allWebKit = processSetting("allWebKit");
  return allWebKit === "1";
}

// Playwright receives the address from the listening server after loading
// its config. Only the workers, which reload it, need the address.
function playwrightSiteOrigin(): string | undefined {
  const origin = processSetting("buddySystemTestOrigin");
  return origin;
}

// The public certificate captured from the system test server's output.
function playwrightCertificatePath(): string {
  const certificatePath = processSetting("nodeExtraCaCerts");
  if (certificatePath === undefined) {
    throw new Error("The run needs the system test site's certificate");
  }
  return certificatePath;
}

// Throws unless this process has one suite's settings, so no test runs
// against the development database or sends real email.
function checkSuiteEnvironment(): void {
  const databaseUrl = processSetting("databaseUrl");
  const emailTransport = processSetting("emailTransport");
  const suites: readonly Suite[] = ["server", "system"];
  const ours = suites.some((suite) => localDatabase(suite).url === databaseUrl);
  if (!ours || emailTransport !== "outbox") {
    throw new Error(
      "These tests run only with their suite's settings: run them through mise run //apps/web:test:server or the relevant built-site test task.",
    );
  }
}

export type { Suite };
export {
  applySuiteEnvironment,
  checkSuiteEnvironment,
  isBrowserStressRun,
  playwrightCertificatePath,
  playwrightRunId,
  playwrightSiteOrigin,
  suiteEnvironment,
};
