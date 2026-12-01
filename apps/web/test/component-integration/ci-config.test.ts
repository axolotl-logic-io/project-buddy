// Guard the CI workflow's isolation: it runs PR code with a test database on
// the runner, so it holds no secret and can write nothing.
import { spawnSync } from "node:child_process";
import { describe, expect, test } from "vitest";
import {
  at,
  parseWorkflow,
  stepOf,
  textAt,
} from "./release-config-test-kit.ts";

const WORKFLOWS = import.meta.glob<string>(
  "../../../../.github/workflows/ci.yml",
  { query: "?raw", import: "default", eager: true },
);
const ciWorkflow: string =
  WORKFLOWS["../../../../.github/workflows/ci.yml"] ?? "";

const COMMENT_LINE = /^\s*#/u;
const SECRET_REFERENCE = /\bsecrets\./u;
const WORKFLOW = parseWorkflow(ciWorkflow);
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

function runGate(
  event: string,
  needs: string,
): { status: number | null; stderr: string } {
  const step = stepOf(WORKFLOW, "test", "name", "Check required job results");
  const result = spawnSync(
    "env",
    [
      `GITHUB_EVENT_NAME=${event}`,
      `CI_NEEDS=${needs}`,
      "bash",
      "-e",
      "-c",
      textAt(step, "run"),
    ],
    { encoding: "utf8", timeout: 5000 },
  );
  if (result.error !== undefined) {
    throw result.error;
  }
  return result;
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
    expect(at(WORKFLOW, "jobs", "test", "needs")).toEqual(REQUIRED_JOBS);
    const step = stepOf(WORKFLOW, "test", "name", "Check required job results");
    expect(textAt(step, "if")).toBe("always()");
    expect(textAt(step, "env", "CI_NEEDS")).toContain("toJSON(needs)");
  });

  test.each(["pull_request", "push"])("passes a successful %s run", (event) => {
    const { status, stderr } = requiredResults(event);
    expect(status, stderr).toBe(0);
  });

  test.each(REQUIRED_JOBS)(
    "rejects a non-success result from %s on a PR",
    (job) => {
      for (const result of ["failure", "cancelled", "skipped", undefined]) {
        const outcome = requiredResults("pull_request", { job, result });
        expect(outcome.status).toBe(1);
        expect(outcome.stderr).toContain(`${job}: ${result ?? "missing"}`);
      }
    },
  );

  test("accepts the migration skip on a push only alongside successful test jobs", () => {
    const outcome = requiredResults("push", {
      job: "test-system",
      result: "skipped",
    });
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain("test-system: skipped");
    expect(outcome.stderr).not.toContain("migration-upgrade");
  });

  test("rejects invalid or incomplete job results", () => {
    for (const input of ["", "{", "{}"]) {
      expect(runGate("pull_request", input).status).toBe(1);
    }
  });
});

describe("the CI workflow's quarantine", () => {
  test("lets each test task choose from the event and base branch", () => {
    expect(textAt(WORKFLOW, "env", "PB_QUARANTINE")).toBe("ci");
  });

  test("starts a new run when a pull request is retargeted", () => {
    expect(at(WORKFLOW, "on", "pull_request", "types")).toEqual([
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
    expect(at(WORKFLOW, "jobs", "test", "permissions")).toEqual({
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

  test("runs the quarantined tests in a job that can't fail the run", () => {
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
    for (const lane of ["repository", "browser", "server", "system"]) {
      const step = stepOf(WORKFLOW, "test-quarantined", "id", lane);
      expect(textAt(step, "env", "PB_QUARANTINE")).toBe("only");
      expect(textAt(step, "if")).toBe(
        `steps.quarantined.outputs.${lane} != ''`,
      );
      expect(textAt(step, "run")).toContain(`//apps/web:test:${lane}`);
    }
  });
});
