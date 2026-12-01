// Guard the CI workflow's isolation: it runs PR code with a test database on
// the runner, so it holds no secret and can write nothing.
import { describe, expect, test } from "vitest";
import { subprocesses } from "../support/subprocess-test-kit.mts";
import { REPOSITORY_TEST_TIMEOUT_MS } from "../support/test-timeouts.mts";
import {
  at,
  parseWorkflow,
  stepOf,
  textAt,
} from "./release-config-test-kit.ts";

const subprocess = subprocesses(REPOSITORY_TEST_TIMEOUT_MS);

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

async function runGate(
  event: string,
  needs: string,
): Promise<{ status: number | null; stderr: string }> {
  const step = stepOf(WORKFLOW, "test", "name", "Check required job results");
  return await subprocess.run(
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
    expect(at(WORKFLOW, "jobs", "test", "needs")).toEqual(REQUIRED_JOBS);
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
    const results = await Promise.all(
      ["", "{", "{}"].map((input) => runGate("pull_request", input)),
    );
    for (const { status } of results) {
      expect(status).toBe(1);
    }
  });
});
