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
    "../../../../.github/workflows/lint.yml",
    "../../../../.github/workflows/repository-tests.yml",
    "../../../../.github/workflows/script-tests.yml",
    "../../../../.github/workflows/server-tests.yml",
    "../../../../.github/workflows/ui-integration-tests.yml",
    "../../../../.github/workflows/built-site-tests.yml",
    "../../../../.github/workflows/migration-upgrade.yml",
    "../../../../.github/actions/setup-playwright/action.yml",
    "../../../../.github/workflows/browser-stress.yml",
    "../../../../.github/workflows/dependency-audit.yml",
    "../../../../mise.toml",
  ],
  { query: "?raw", import: "default", eager: true },
);
const REQUIRED_WORKFLOWS = [
  { file: "lint", pushBranches: ["main"], jobNames: ["lint"] },
  {
    file: "repository-tests",
    pushBranches: ["main"],
    jobNames: ["test-repository"],
  },
  { file: "script-tests", pushBranches: ["main"], jobNames: ["test-scripts"] },
  { file: "server-tests", pushBranches: ["main"], jobNames: ["test-server"] },
  {
    file: "ui-integration-tests",
    pushBranches: ["main"],
    jobNames: ["test-ui-integration", "test-playwright-helpers"],
  },
  {
    file: "built-site-tests",
    pushBranches: ["main"],
    jobNames: ["test-built-site-shards", "test-built-site"],
  },
  {
    file: "migration-upgrade",
    pushBranches: undefined,
    jobNames: ["migration-upgrade"],
  },
];
const requiredWorkflows = REQUIRED_WORKFLOWS.map((config) => {
  const { file } = config;
  const source = WORKFLOWS[`../../../../.github/workflows/${file}.yml`] ?? "";
  return { ...config, source, workflow: parseWorkflow(source) };
});

const COMMENT_LINE = /^\s*#/u;
const SECRET_REFERENCE = /\bsecrets\./u;
const WORKFLOW = {
  jobs: Object.fromEntries(
    requiredWorkflows
      .map(({ workflow }) => at(workflow, "jobs"))
      .filter(isMapping)
      .flatMap((jobs) => Object.entries(jobs)),
  ),
};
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
  /(?:test:(?:ui-integration|system|acceptance|built-site|playwright-helpers)\b|playwright\s+test\b|vitest\b[^\n]*(?:--browser\b|--project[^\n]*browser))/gu;
const COMBINED_TEST_TASK =
  /^\s*mise\s+run\s+["']?(?:\/\/apps\/(?:web|\.\.\.):)?test(?:["']|\s|$)/mu;
const MAX_BROWSER_INSTALL_MINUTES = 6;
// Allow a 25-minute cold apt install and time for its cleanup.
const MIN_PACKAGE_STEP_MINUTES = 26;
const MAX_PACKAGE_STEP_MINUTES = 30;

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

describe("required workflows", () => {
  test.each([
    { job: "test-repository", task: "test:repository" },
    { job: "test-scripts", task: "test:scripts" },
    { job: "test-server", task: "test:server" },
    { job: "test-ui-integration", task: "test:ui-integration" },
    { job: "test-playwright-helpers", task: "test:playwright-helpers" },
    { job: "test-built-site-shards", task: "test:built-site" },
  ])("$job runs only its matching test task", ({ job, task }) => {
    const commands = stepsOf(WORKFLOW, job)
      .map((step) => textAt(step, "run"))
      .filter((run) => run.includes("//apps/web:test:"));

    expect(commands).toHaveLength(1);
    expect(commands[0]).toContain(`//apps/web:${task}`);
  });

  test.each(requiredWorkflows)(
    "$file runs its own checks with read-only permissions",
    ({ jobNames, source, workflow }) => {
      expect.hasAssertions();

      const code = source
        .split("\n")
        .filter((line) => !COMMENT_LINE.test(line))
        .join("\n");
      const jobs = at(workflow, "jobs");
      requireTestCondition(isMapping(jobs), "Workflow has no jobs");

      expect(Object.keys(jobs)).toStrictEqual(jobNames);
      expect(code).not.toBe("");
      expect(code).not.toMatch(SECRET_REFERENCE);
      expect(at(workflow, "permissions")).toStrictEqual({ contents: "read" });

      for (const job of Object.values(jobs)) {
        requireTestCondition(isMapping(job), "Invalid job configuration");

        expect(at(job, "permissions")).toBeUndefined();
      }
    },
  );

  test.each(requiredWorkflows)(
    "$file reports required checks on every PR into main",
    ({ pushBranches, workflow }) => {
      expect(at(workflow, "on", "pull_request")).toStrictEqual({
        branches: ["main"],
        types: ["opened", "synchronize", "reopened", "edited"],
      });
      expect(at(workflow, "on", "push", "branches")).toStrictEqual(
        pushBranches,
      );

      const group = textAt(workflow, "concurrency", "group");

      expect(group).toContain("github.workflow");
      expect(group).toContain(
        "github.event.action == 'edited' && !github.event.changes.base && github.run_id",
      );
    },
  );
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
        expect(textAt(step, "run"), job).not.toContain(
          "test:system-integration",
        );
      }
      const suites = steps.flatMap(
        (step) => textAt(step, "run").match(BROWSER_SUITE) ?? [],
      );

      expect(suites.length, `${job}: ${suites.join(", ")}`).toBeLessThanOrEqual(
        1,
      );
    }
  });

  test("gives every tool install a token", () => {
    expect.hasAssertions();

    const jobs = at(WORKFLOW, "jobs");
    requireTestCondition(isMapping(jobs), "CI has no jobs");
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
    { workflow: WORKFLOW, job: "test-ui-integration", minutesForRestOfJob: 30 },
    {
      workflow: WORKFLOW,
      job: "test-playwright-helpers",
      minutesForRestOfJob: 30,
    },
    {
      workflow: WORKFLOW,
      job: "test-built-site-shards",
      minutesForRestOfJob: 30,
    },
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

  test("test-built-site requires both Playwright shards", async () => {
    expect.hasAssertions();

    const job = "test-built-site-shards";

    expect(
      at(WORKFLOW, "jobs", job, "strategy", "matrix", "shard"),
    ).toStrictEqual(["1", "2"]);
    expect(textAt(WORKFLOW, "jobs", job, "strategy", "fail-fast")).toBe(
      "false",
    );

    const builtSite = stepOf(WORKFLOW, job, "id", "built-site");

    expect(textAt(builtSite, "run")).toContain("//apps/web:test:built-site");
    expect(textAt(builtSite, "run")).toContain("--shard=$SHARD/$SHARD_TOTAL");
    expect(textAt(builtSite, "env", "SHARD")).toContain("matrix.shard");
    expect(textAt(builtSite, "env", "SHARD_TOTAL")).toContain(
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
    ).toStrictEqual(["test-timings-built-site", "playwright-report"]);
    expect(at(WORKFLOW, "jobs", "test-built-site", "needs")).toStrictEqual([
      job,
    ]);
    expect(textAt(WORKFLOW, "jobs", "test-built-site", "if")).toBe("always()");

    const gate = stepOf(
      WORKFLOW,
      "test-built-site",
      "name",
      "Check Playwright shard results",
    );

    expect(textAt(gate, "env", "SHARD_RESULT")).toContain(
      "needs.test-built-site-shards.result",
    );
    expect(textAt(gate, "env", "SHARD_ONE")).toContain(
      "needs.test-built-site-shards.outputs.shard-1",
    );
    expect(textAt(gate, "env", "SHARD_TWO")).toContain(
      "needs.test-built-site-shards.outputs.shard-2",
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

  test("preserves failure attachments from the two browser runners", () => {
    expect.hasAssertions();

    const vitest = stepOf(
      WORKFLOW,
      "test-ui-integration",
      "name",
      "Upload UI integration attachments",
    );

    expect(textAt(vitest, "if")).toBe("failure()");
    expect(textAt(vitest, "with", "path")).toBe(
      "apps/web/.vitest/attachments/",
    );
    expect(textAt(vitest, "with", "include-hidden-files")).toBe("true");

    const playwright = stepOf(
      WORKFLOW,
      "test-built-site-shards",
      "name",
      "Upload the Playwright report",
    );

    expect(textAt(playwright, "if")).toBe(
      "failure() && steps.built-site.outcome == 'failure'",
    );
    expect(textAt(playwright, "with", "path")).toContain("/results/");

    for (const step of [vitest, playwright]) {
      expect(textAt(step, "with", "retention-days")).toBe("30");
    }
  });

  test.each([
    { job: "test-repository", count: 1 },
    { job: "test-server", count: 1 },
    { job: "test-ui-integration", count: 1 },
    { job: "test-built-site-shards", count: 1 },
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
