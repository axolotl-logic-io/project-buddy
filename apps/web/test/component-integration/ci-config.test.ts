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
    "../../../../.github/actions/setup-playwright/action.yml",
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
const SETUP_PATH = "./.github/actions/setup-playwright";
const SETUP = parseWorkflow(
  WORKFLOWS["../../../../.github/actions/setup-playwright/action.yml"] ?? "",
);
const SHARD_SUFFIX = /-\$\{\{\s*matrix\.shard\s*\}\}$/u;
const INSTALL_MINUTES = / (?<minutes>[0-9]+)m /u;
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
const MAX_BROWSER_INSTALL_MINUTES = 6;
// Allow a 25-minute cold apt install and time for its cleanup.
const MIN_PACKAGE_STEP_MINUTES = 26;
const MAX_PACKAGE_STEP_MINUTES = 30;
const EVIDENCE_JOBS = [
  "test-fast",
  "test-server",
  "test-browser",
  "test-system-shards",
];

const REQUIRED_JOBS = [
  "lint",
  "test-fast",
  "test-server",
  "test-browser",
  "test-system",
  "migration-upgrade",
];

function setupStep(name: string): ReturnType<typeof stepOf> {
  const steps = at(SETUP, "runs", "steps");
  requireTestCondition(Array.isArray(steps), "Playwright setup has no steps");
  const step = steps
    .filter(isMapping)
    .find((each) => textAt(each, "name") === name);
  requireTestCondition(
    step !== undefined,
    `Playwright setup is missing ${name}`,
  );
  return step;
}

function installMinutes(name: string): number {
  const { minutes } =
    INSTALL_MINUTES.exec(textAt(setupStep(name), "run"))?.groups ?? {};
  return Number(minutes);
}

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

describe("CI for main", () => {
  test("includes quarantined tests in the required run", () => {
    expect(textAt(WORKFLOW, "env", "PB_QUARANTINE")).toBe("run");
  });

  test("starts a new run when a pull request is retargeted", () => {
    expect(at(WORKFLOW, "on", "pull_request", "branches")).toStrictEqual([
      "main",
    ]);
    expect(at(WORKFLOW, "on", "push", "branches")).toStrictEqual(["main"]);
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
      const suites = steps.flatMap(
        (step) => textAt(step, "run").match(BROWSER_SUITE) ?? [],
      );

      expect(suites.length, `${job}: ${suites.join(", ")}`).toBeLessThanOrEqual(
        1,
      );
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
    { workflow: WORKFLOW, job: "test-system-shards", minutesForRestOfJob: 30 },
    { workflow: STRESS, job: "browser-stress", minutesForRestOfJob: 60 },
  ])(
    "$job uses the cached and bounded Playwright setup",
    ({ workflow, job, minutesForRestOfJob }) => {
      expect(
        stepsOf(workflow, job).map((step) => textAt(step, "uses")),
      ).toContain(SETUP_PATH);

      const browserMinutes = installMinutes("Install Playwright browsers");
      const packageMinutes = installMinutes(
        "Install Playwright system packages",
      );
      const jobMinutes = Number(
        textAt(workflow, "jobs", job, "timeout-minutes"),
      );

      expect(
        jobMinutes - browserMinutes - packageMinutes,
      ).toBeGreaterThanOrEqual(minutesForRestOfJob);
    },
  );

  test("the shared setup caches all headless browsers and bounds both installs", () => {
    const browsers = setupStep("Cache Playwright browsers");
    const packages = setupStep("Cache Playwright system packages");

    expect(textAt(browsers, "with", "path")).toBe("~/.cache/ms-playwright");
    expect(textAt(browsers, "with", "key")).toContain("outputs.browsers");
    expect(textAt(packages, "with", "path")).toContain("/playwright-debs");
    expect(textAt(packages, "with", "key")).toContain("outputs.packages");

    const install = setupStep("Install Playwright browsers");

    expect(textAt(install, "if")).toContain("outputs.cache-hit != 'true'");
    expect(textAt(install, "run")).toContain(
      "./node_modules/.bin/playwright install --only-shell chromium webkit firefox",
    );
    expect(installMinutes("Install Playwright browsers")).toBeGreaterThan(0);
    expect(installMinutes("Install Playwright browsers")).toBeLessThanOrEqual(
      MAX_BROWSER_INSTALL_MINUTES,
    );
    expect(
      installMinutes("Install Playwright system packages"),
    ).toBeGreaterThanOrEqual(MIN_PACKAGE_STEP_MINUTES);
    expect(
      installMinutes("Install Playwright system packages"),
    ).toBeLessThanOrEqual(MAX_PACKAGE_STEP_MINUTES);
  });

  test("test-system requires both Playwright shards", async () => {
    expect.hasAssertions();

    const job = "test-system-shards";

    expect(
      at(WORKFLOW, "jobs", job, "strategy", "matrix", "shard"),
    ).toStrictEqual(["1", "2"]);
    expect(textAt(WORKFLOW, "jobs", job, "strategy", "fail-fast")).toBe(
      "false",
    );

    const system = stepOf(WORKFLOW, job, "id", "system");

    expect(textAt(system, "run")).toContain("--shard=$SHARD/$SHARD_TOTAL");
    expect(textAt(system, "env", "SHARD")).toContain("matrix.shard");
    expect(textAt(system, "env", "SHARD_TOTAL")).toContain(
      "strategy.job-total",
    );

    const uploads = stepsOf(WORKFLOW, job).filter((step) =>
      textAt(step, "uses").startsWith("actions/upload-artifact@"),
    );
    for (const step of uploads) {
      expect(textAt(step, "with", "name")).toMatch(SHARD_SUFFIX);
    }

    expect(
      uploads.map((step) =>
        textAt(step, "with", "name").replace(SHARD_SUFFIX, ""),
      ),
    ).toStrictEqual([
      "use-case-evidence-system",
      "test-timings-system",
      "playwright-report",
    ]);

    const evidence = stepOf(WORKFLOW, job, "name", "Upload use-case evidence");

    expect(textAt(evidence, "if")).toBe(
      "always() && steps.system.outcome == 'success'",
    );
    expect(at(WORKFLOW, "jobs", "test-system", "needs")).toStrictEqual([job]);
    expect(textAt(WORKFLOW, "jobs", "test-system", "if")).toBe("always()");

    const gate = stepOf(
      WORKFLOW,
      "test-system",
      "name",
      "Check Playwright shard results",
    );

    expect(textAt(gate, "env", "SHARD_RESULT")).toContain(
      "needs.test-system-shards.result",
    );
    expect(textAt(gate, "env", "SHARD_ONE")).toContain(
      "needs.test-system-shards.outputs.shard-1",
    );
    expect(textAt(gate, "env", "SHARD_TWO")).toContain(
      "needs.test-system-shards.outputs.shard-2",
    );

    const cases = [
      { result: "success", one: "passed", two: "passed", status: 0 },
      { result: "failure", one: "passed", two: "passed", status: 1 },
      { result: "cancelled", one: "passed", two: "", status: 1 },
      { result: "success", one: "", two: "passed", status: 1 },
      { result: "success", one: "passed", two: "", status: 1 },
    ];
    await Promise.all(
      cases.map(async ({ result, one, two, status }) => {
        const actual = await subprocesses().run(
          "env",
          [
            `SHARD_RESULT=${result}`,
            `SHARD_ONE=${one}`,
            `SHARD_TWO=${two}`,
            "bash",
            "-e",
            "-c",
            textAt(gate, "run"),
          ],
          { allowFailure: true },
        );

        expect(actual.status, actual.stderr).toBe(status);
      }),
    );
  });

  test.each(EVIDENCE_JOBS)(
    "%s uploads use-case evidence for 30 days",
    (job) => {
      const step = stepOf(WORKFLOW, job, "name", "Upload use-case evidence");

      expect(textAt(step, "if")).toContain("always()");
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
      "test-system-shards",
      "name",
      "Upload the Playwright report",
    );

    expect(textAt(playwright, "if")).toBe(
      "failure() && steps.system.outcome == 'failure'",
    );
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
    expect(at(AUDIT, "on", "push", "branches")).toStrictEqual(["main"]);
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
