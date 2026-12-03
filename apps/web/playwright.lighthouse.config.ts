import { defineConfig } from "@playwright/test";
import system, { testWebServers } from "./playwright.config.ts";
import { lighthouseRun } from "./test/lighthouse/run-options.ts";
import { LIGHTHOUSE_RUN_BUDGET } from "./test/support/test-timeouts.mts";

const { action, category, page } = lighthouseRun();
const testMatch: string[] = [];
if (action === undefined) {
  testMatch.push("**/lighthouse.spec.ts");
}
if (category === "performance" && page === undefined) {
  testMatch.push("**/actions.spec.ts");
}

export default defineConfig({
  ...system,
  testDir: "./test/lighthouse",
  testMatch,
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 120_000,
  globalTimeout: LIGHTHOUSE_RUN_BUDGET.timeout,
  expect: { timeout: 5000 },
  use: { ...system.use, trace: "off" },
  reporter: [["dot"], ["./test/lighthouse/reporter.ts"]],
  webServer: testWebServers(true),
});
