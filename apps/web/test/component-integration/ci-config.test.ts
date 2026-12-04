// Guard the CI workflow's isolation: it runs PR code with a test database on
// the runner, so it holds no secret and can write nothing.

import { describe, expect, test } from "vitest";
import { matching } from "../support/matchers.mts";
import { subprocesses } from "../support/subprocess-test-kit.mts";
import { requireTestCondition } from "../support/test-condition.ts";
import {
  at,
  isMapping,
  parseWorkflow,
  stepOf,
  stepsOf,
  textAt,
} from "./release-config-test-kit.ts";

const WORKFLOWS = import.meta.glob<string>(
  [
    "../../../../.github/workflows/ci.yml",
    "../../../../.github/workflows/browser-stress.yml",
    "../../../../.github/workflows/dependency-audit.yml",
    "../../../../mise.toml",
  ],
  { query: "?raw", import: "default", eager: true },
);
const ciWorkflow: string =
  WORKFLOWS["../../../../.github/workflows/ci.yml"] ?? "";

const COMMENT_LINE = /^\s*#/u;
const SECRET_REFERENCE = /\bsecrets\./u;
const WORKFLOW = parseWorkflow(ciWorkflow);
const STRESS = parseWorkflow(
  WORKFLOWS["../../../../.github/workflows/browser-stress.yml"] ?? "",
);
const AUDIT = parseWorkflow(
  WORKFLOWS["../../../../.github/workflows/dependency-audit.yml"] ?? "",
);
const MISE: string = WORKFLOWS["../../../../mise.toml"] ?? "";
const AUDIT_LINT_DEPENDENCY = /depends.*audit:dependencies/u;
const BROWSER_SUITE =
  /(?:test:(?:browser|system)\b|playwright\s+test\b|vitest\b[^\n]*(?:--browser\b|--project[^\n]*browser))/gu;
const COMBINED_TEST_TASK =
  /(?:test:e2e\b|^\s*mise\s+run\s+["']?(?:\/\/apps\/(?:web|\.\.\.):)?test(?:["']|\s|$))/mu;
const QUARANTINE_LANES = ["repository", "browser", "server", "system"];
const BROWSER_TEST_LANES: Readonly<Record<string, readonly string[]>> = {
  "test-quarantined": QUARANTINE_LANES,
};
const MAX_BROWSER_INSTALL_MINUTES = 6;
// Allow a 25-minute cold apt install and time for its cleanup.
const MIN_PACKAGE_STEP_MINUTES = 26;
const MAX_PACKAGE_STEP_MINUTES = 30;
const EVIDENCE_JOBS = [
  "test-fast",
  "test-server",
  "test-browser",
  "test-system",
];

const REQUIRED_JOBS = [
  "lint",
  "test-fast",
  "test-server",
  "test-browser",
  "test-system",
  "migration-upgrade",
];

function requiredResults(
  event: string,
  change?: { job: string; result: string | undefined },
): ReturnType<typeof runGate> {
  const entries = REQUIRED_JOBS.map((job) => {
    let result = "success";
    if (job === "migration-upgrade" && event === "push") {
      result = "skipped";
    }
    if (change?.job === job) {
      return [job, { result: change.result }];
    }
    return [job, { result }];
  });
  return runGate(event, JSON.stringify(Object.fromEntries(entries)));
}

async function runGate(
  event: string,
  needs: string,
): Promise<{ status: number | null; stderr: string }> {
  const step = stepOf(WORKFLOW, "test", "name", "Check required job results");
  return await subprocesses().run(
    "env",
    [
      `GITHUB_EVENT_NAME=${event}`,
      `CI_NEEDS=${needs}`,
      "bash",
      "-e",
      "-c",
      textAt(step, "run"),
    ],
    { allowFailure: true },
  );
}

describe("the CI workflow", () => {
  test("reads no secret and has read-only access to the repository", () => {
    const code = ciWorkflow
      .split("\n")
      .filter((line) => !COMMENT_LINE.test(line))
      .join("\n");

    expect(code).not.toBe("");
    expect(code).not.toMatch(SECRET_REFERENCE);
    expect(textAt(WORKFLOW, "permissions", "contents")).toBe("read");
  });

  test("test is evaluated for all required jobs regardless of their results", () => {
    expect(textAt(WORKFLOW, "jobs", "test", "name")).toBe("test");
    expect(textAt(WORKFLOW, "jobs", "test", "if")).toBe("always()");
    expect(at(WORKFLOW, "jobs", "test", "needs")).toStrictEqual(REQUIRED_JOBS);

    const step = stepOf(WORKFLOW, "test", "name", "Check required job results");

    expect(textAt(step, "if")).toBe("always()");
    expect(textAt(step, "env", "CI_NEEDS")).toContain("toJSON(needs)");
  });

  test.each(["pull_request", "push"])(
    "passes a successful %s run",
    async (event) => {
      const { status, stderr } = await requiredResults(event);

      expect(status, stderr).toBe(0);
    },
  );

  test.each(REQUIRED_JOBS)(
    "rejects a non-success result from %s on a PR",
    async (job) => {
      expect.hasAssertions();

      await Promise.all(
        ["failure", "cancelled", "skipped", undefined].map(async (result) => {
          const outcome = await requiredResults("pull_request", {
            job,
            result,
          });

          expect(outcome.status).toBe(1);
          expect(outcome.stderr).toContain(`${job}: ${result ?? "missing"}`);
        }),
      );
    },
  );

  test("accepts the migration skip on a push only alongside successful test jobs", async () => {
    const outcome = await requiredResults("push", {
      job: "test-system",
      result: "skipped",
    });

    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain("test-system: skipped");
    expect(outcome.stderr).not.toContain("migration-upgrade");
  });

  test("rejects invalid or incomplete job results", async () => {
    expect.hasAssertions();

    const results = await Promise.all(
      ["", "{", "{}"].map((input) => runGate("pull_request", input)),
    );
    for (const { status } of results) {
      expect(status).toBe(1);
    }
  });
});

describe("the CI workflow's quarantine", () => {
  test("lets each test task choose from the event and base branch", () => {
    expect(textAt(WORKFLOW, "env", "PB_QUARANTINE")).toBe("ci");
  });

  test("starts a new run when a pull request is retargeted", () => {
    expect(at(WORKFLOW, "on", "pull_request", "types")).toStrictEqual([
      "opened",
      "synchronize",
      "reopened",
      "edited",
    ]);
  });

  test("lets an edit that keeps the base finish beside the PR's own run", () => {
    const group = textAt(WORKFLOW, "concurrency", "group");

    expect(group).toContain(
      "github.event.action == 'edited' && !github.event.changes.base && github.run_id",
    );
  });

  test("checks the quarantined tests' issues with a token that only reads", () => {
    expect(at(WORKFLOW, "jobs", "test", "permissions")).toStrictEqual({
      contents: "read",
      issues: "read",
      "pull-requests": "read",
    });

    const step = stepOf(
      WORKFLOW,
      "test",
      "name",
      "Check the quarantined tests' issues",
    );

    expect(textAt(step, "env", "GITHUB_TOKEN")).toContain("github.token");
    expect(textAt(step, "run")).toContain(
      "scripts/test-env/quarantine-issues.ts",
    );
  });

  test("runs each quarantine lane on a separate runner that can't fail the run", () => {
    expect.hasAssertions();
    expect(
      textAt(WORKFLOW, "jobs", "test-quarantined", "continue-on-error"),
    ).toBe("true");
    expect(at(WORKFLOW, "jobs", "test", "needs")).not.toContain(
      "test-quarantined",
    );

    const listing = stepOf(
      WORKFLOW,
      "test-quarantined",
      "name",
      "List the quarantined tests",
    );

    expect(textAt(listing, "run")).toContain(
      "scripts/test-env/quarantined-files.ts",
    );
    expect(
      at(WORKFLOW, "jobs", "test-quarantined", "strategy", "matrix", "lane"),
    ).toStrictEqual(QUARANTINE_LANES);

    for (const lane of QUARANTINE_LANES) {
      const step = stepOf(WORKFLOW, "test-quarantined", "id", lane);

      expect(textAt(step, "env", "PB_QUARANTINE")).toBe("only");
      expect(textAt(step, "if")).toBe(
        `matrix.lane == '${lane}' && steps.quarantined.outputs.${lane} != ''`,
      );
      expect(textAt(step, "run")).toContain(`//apps/web:test:${lane}`);
    }
  });
});

describe("CI resilience", () => {
  test("runs at most one browser or system suite on any runner", () => {
    expect.hasAssertions();

    const jobs = at(WORKFLOW, "jobs");
    requireTestCondition(isMapping(jobs), "CI has no jobs");
    for (const job of Object.keys(jobs)) {
      const steps = stepsOf(WORKFLOW, job);
      for (const step of steps) {
        expect(textAt(step, "run"), job).not.toMatch(COMBINED_TEST_TASK);
      }
      // A matrix step's explicit lane condition applies to that runner only.
      const { [job]: lanes = [""] } = BROWSER_TEST_LANES;
      for (const lane of lanes) {
        const suites = steps
          .filter((step) => {
            const condition = textAt(step, "if");
            return (
              job !== "test-quarantined" ||
              !condition.startsWith("matrix.lane == '") ||
              condition.startsWith(`matrix.lane == '${lane}' && `)
            );
          })
          .flatMap((step) => textAt(step, "run").match(BROWSER_SUITE) ?? []);

        expect(
          suites.length,
          `${job} ${lane}: ${suites.join(", ")}`,
        ).toBeLessThanOrEqual(1);
      }
    }
  });

  test("gives every tool install a token while keeping CI permissions read-only", () => {
    expect.hasAssertions();

    const jobs = at(WORKFLOW, "jobs");
    requireTestCondition(isMapping(jobs), "CI has no jobs");
    const workflowPermissions = at(WORKFLOW, "permissions");
    const jobPermissions = Object.keys(jobs).map((job) =>
      at(WORKFLOW, "jobs", job, "permissions"),
    );
    const permissions = [workflowPermissions, ...jobPermissions].filter(
      isMapping,
    );

    expect(jobPermissions).not.toContain("write-all");
    expect(permissions.flatMap((entry) => Object.values(entry))).not.toContain(
      "write",
    );

    const installs = Object.keys(jobs)
      .flatMap((job) => stepsOf(WORKFLOW, job))
      .filter(
        (step) =>
          textAt(step, "uses").startsWith("jdx/mise-action@") ||
          textAt(step, "run") === "mise run lint",
      );

    expect(installs.length).toBeGreaterThan(0);

    for (const step of installs) {
      expect(textAt(step, "env", "MISE_GITHUB_TOKEN")).toContain(
        "github.token",
      );
    }
  });

  test.each([
    { workflow: WORKFLOW, job: "test-browser", minutesForRestOfJob: 30 },
    { workflow: WORKFLOW, job: "test-system", minutesForRestOfJob: 30 },
    { workflow: WORKFLOW, job: "test-quarantined", minutesForRestOfJob: 50 },
    { workflow: STRESS, job: "browser-stress", minutesForRestOfJob: 60 },
  ])(
    "$job installs every test browser, caches both Playwright downloads and bounds their installs",
    ({ workflow, job, minutesForRestOfJob }) => {
      const browsers = stepOf(
        workflow,
        job,
        "name",
        "Cache Playwright browsers",
      );
      const packages = stepOf(
        workflow,
        job,
        "name",
        "Cache Playwright system packages",
      );

      expect(textAt(browsers, "with", "path")).toBe("~/.cache/ms-playwright");
      expect(textAt(browsers, "with", "key")).toContain("outputs.browsers");
      expect(textAt(packages, "with", "path")).toContain("/playwright-debs");
      expect(textAt(packages, "with", "key")).toContain("outputs.packages");

      const installBrowsers = stepOf(
        workflow,
        job,
        "name",
        "Install Playwright browsers",
      );

      expect(textAt(installBrowsers, "if")).toContain(
        "outputs.cache-hit != 'true'",
      );

      const installPackages = stepOf(
        workflow,
        job,
        "name",
        "Install Playwright system packages",
      );

      // The suites run in every one of these browsers (#1466).
      expect(textAt(installBrowsers, "run")).toBe(
        "./node_modules/.bin/playwright install chromium webkit firefox",
      );

      const browserMinutes = Number(textAt(installBrowsers, "timeout-minutes"));

      expect(browserMinutes).toBeGreaterThan(0);
      expect(browserMinutes).toBeLessThanOrEqual(MAX_BROWSER_INSTALL_MINUTES);

      const packageMinutes = Number(textAt(installPackages, "timeout-minutes"));

      expect(packageMinutes).toBeGreaterThanOrEqual(MIN_PACKAGE_STEP_MINUTES);
      expect(packageMinutes).toBeLessThanOrEqual(MAX_PACKAGE_STEP_MINUTES);

      const jobMinutes = Number(
        textAt(workflow, "jobs", job, "timeout-minutes"),
      );

      expect(
        jobMinutes - browserMinutes - packageMinutes,
      ).toBeGreaterThanOrEqual(minutesForRestOfJob);
    },
  );

  test.each(EVIDENCE_JOBS)(
    "%s uploads use-case evidence after failures for 30 days",
    (job) => {
      const step = stepOf(WORKFLOW, job, "name", "Upload use-case evidence");

      expect(textAt(step, "if")).toBe("always()");
      expect(textAt(step, "with", "retention-days")).toBe("30");
      expect(textAt(step, "with", "if-no-files-found")).toBe("error");
    },
  );

  test("preserves failure attachments from the two browser runners", () => {
    expect.hasAssertions();

    const vitest = stepOf(
      WORKFLOW,
      "test-browser",
      "name",
      "Upload Vitest browser attachments",
    );

    expect(textAt(vitest, "if")).toBe("failure()");
    expect(textAt(vitest, "with", "path")).toBe(
      "apps/web/.vitest/attachments/",
    );
    expect(textAt(vitest, "with", "include-hidden-files")).toBe("true");

    const playwright = stepOf(
      WORKFLOW,
      "test-system",
      "name",
      "Upload the Playwright report",
    );

    expect(textAt(playwright, "if")).toBe("failure()");
    expect(textAt(playwright, "with", "path")).toContain("/results/");

    for (const step of [vitest, playwright]) {
      expect(textAt(step, "with", "retention-days")).toBe("30");
    }
  });

  test.each([
    ...EVIDENCE_JOBS.filter((job) => job !== "test-fast").map((job) => ({
      job,
      count: 1,
    })),
    { job: "test-fast", count: 2 },
    { job: "migration-upgrade", count: 1 },
    { job: "test-quarantined", count: 1 },
  ])(
    "$job uploads JSON timings for completed test commands regardless of result",
    ({ job, count }) => {
      expect.hasAssertions();

      const uploads = stepsOf(WORKFLOW, job).filter((step) =>
        textAt(step, "with", "name").startsWith("test-timings-"),
      );

      expect(uploads).toHaveLength(count);

      for (const step of uploads) {
        expect(textAt(step, "if")).toContain("always()");
        expect(textAt(step, "if")).toContain('"success","failure"');
        expect(textAt(step, "with", "path")).toContain(".json");
        expect(textAt(step, "with", "if-no-files-found")).toBe("error");
      }
    },
  );

  test("reviews newly introduced dependencies at all severities", () => {
    const review = stepOf(
      WORKFLOW,
      "lint",
      "name",
      "Review dependency changes",
    );

    expect(textAt(review, "if")).toBe("github.event_name == 'pull_request'");
    expect(textAt(review, "uses")).toContain(
      "actions/dependency-review-action@",
    );
    expect(textAt(review, "with", "fail-on-severity")).toBe("low");
    expect(textAt(review, "with", "fail-on-scopes")).toBe(
      "runtime, development, unknown",
    );
    expect(at(review, "with", "allow-ghsas")).toBeUndefined();
  });

  test("gates pull requests on high and critical runtime advisories", () => {
    const audit = stepOf(
      WORKFLOW,
      "lint",
      "name",
      "Audit runtime dependencies for high and critical advisories",
    );

    expect(textAt(audit, "if")).toBe("github.event_name == 'pull_request'");
    expect(textAt(audit, "run")).toBe(
      "npm audit --omit=dev --audit-level=high",
    );
    expect(at(audit, "continue-on-error")).toBeUndefined();
  });

  test("reports lockfile advisories on trusted pushes and on a schedule", () => {
    expect(MISE).toContain('tasks."audit:dependencies"');
    expect(MISE).not.toMatch(AUDIT_LINT_DEPENDENCY);
    expect(at(AUDIT, "on", "pull_request")).toBeUndefined();
    expect(at(AUDIT, "on", "pull_request_target")).toBeUndefined();
    expect(at(AUDIT, "on", "push", "paths")).toStrictEqual([
      "package-lock.json",
    ]);
    expect(at(AUDIT, "on", "push", "branches")).toStrictEqual([
      "integration",
      "main",
    ]);
    expect(at(AUDIT, "on", "schedule")).toStrictEqual([
      matching.objectContaining({ cron: matching.any(String) }),
    ]);

    const report = stepOf(AUDIT, "npm-audit", "name", "File advisories");

    expect(textAt(report, "if")).toBe("steps.audit.outputs.findings == 'true'");
    expect(textAt(AUDIT, "jobs", "npm-audit", "permissions", "issues")).toBe(
      "write",
    );
  });

  test("starts stress testing on demand and uploads results even on failure", () => {
    expect(
      at(STRESS, "on", "workflow_dispatch", "inputs", "browser", "options"),
    ).toStrictEqual(["webkit", "chromium", "firefox"]);

    const run = stepOf(
      STRESS,
      "browser-stress",
      "name",
      "Run the file under CPU load",
    );

    expect(textAt(run, "env", "REPETITIONS")).toContain("inputs.repetitions");
    expect(textAt(run, "env", "TEST_FILE")).toContain("inputs.file");
    expect(textAt(run, "run")).toContain("browser-stress.sh");

    const upload = stepOf(
      STRESS,
      "browser-stress",
      "name",
      "Upload stress results",
    );

    expect(textAt(upload, "if")).toBe("always()");
    expect(textAt(upload, "with", "retention-days")).toBe("30");
  });
});
