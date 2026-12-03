// CI fails while a quarantined test's issue is closed or missing, so a
// fixed flake leaves quarantine (scripts/test-env/quarantine-issues.ts).
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  gitHubIssueState,
  type IssueState,
  issueProblems,
} from "../../../../scripts/test-env/quarantine-issues.ts";

const OPEN = 1;
const CLOSED = 2;
const MISSING = 3;
const STATES = new Map<number, IssueState>([
  [OPEN, "open"],
  [CLOSED, "closed"],
]);

function stateOf(issue: number): Promise<IssueState> {
  return Promise.resolve(STATES.get(issue) ?? "missing");
}

function quarantined(issue: number): {
  file: string;
  test: string;
  issue: number;
  since: string;
} {
  return { file: "test/x.test.ts", test: "flaky", issue, since: "2026-12-01" };
}

describe("GitHub issue lookup", () => {
  beforeEach(() => {
    vi.stubEnv("GITHUB_REPOSITORY", "example/project");
    vi.stubEnv("GITHUB_TOKEN", "test-token");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("rejects an open pull request number", async () => {
    function reply(): Promise<Response> {
      return Promise.resolve(
        new Response('{"state":"open","pull_request":{}}'),
      );
    }

    await expect(gitHubIssueState(OPEN, reply)).rejects.toThrow(
      "GitHub #1 is a pull request. Give the open issue about its flake.",
    );
  });

  test("reports a missing issue when GitHub answers 404", async () => {
    function reply(): Promise<Response> {
      return Promise.resolve(new Response(null, { status: 404 }));
    }

    await expect(gitHubIssueState(MISSING, reply)).resolves.toBe("missing");
  });

  test("reports GitHub errors with the issue number", async () => {
    function reply(): Promise<Response> {
      return Promise.resolve(new Response(null, { status: 403 }));
    }

    await expect(gitHubIssueState(OPEN, reply)).rejects.toThrow(
      "GitHub answered 403 for issue #1",
    );
  });

  test.each(["GITHUB_TOKEN", "GITHUB_REPOSITORY"])(
    "refuses to query GitHub without %s",
    async (name) => {
      vi.stubEnv(name, undefined);
      const request = vi.fn<typeof fetch>();

      await expect(gitHubIssueState(OPEN, request)).rejects.toThrow(
        "Set GITHUB_REPOSITORY and a GITHUB_TOKEN",
      );
      expect(request).not.toHaveBeenCalled();
    },
  );

  test("fails the lookup when GitHub is unreachable", async () => {
    function request(): Promise<Response> {
      return Promise.reject(new Error("connection reset"));
    }

    await expect(gitHubIssueState(OPEN, request)).rejects.toThrow(
      "connection reset",
    );
  });
});

describe("quarantine issues", () => {
  test("passes while every issue is open", async () => {
    await expect(
      issueProblems([quarantined(OPEN)], stateOf),
    ).resolves.toStrictEqual([]);
  });

  test("names a closed issue and a missing one", async () => {
    await expect(
      issueProblems(
        [quarantined(OPEN), quarantined(CLOSED), quarantined(MISSING)],
        stateOf,
      ),
    ).resolves.toStrictEqual([
      "test/x.test.ts > flaky: issue #2 is closed. If its flake is fixed, remove the test's quarantine tag and its entry in test/quarantine.mts; if not, reopen the issue.",
      "test/x.test.ts > flaky: issue #3 doesn't exist. Give the open issue about its flake.",
    ]);
  });
});
