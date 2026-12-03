import { describe, expect, test, vi } from "vitest";
import { releasePullRequestRun } from "../../../../../../scripts/ops/deploy.ts";

describe("deployment", () => {
  test("waits for the release pull request's own run on the integration head", () => {
    const sha = "integration-tip";
    const read = vi.fn<
      NonNullable<Parameters<typeof releasePullRequestRun>[2]>
    >(() => "48\t1201");

    expect(releasePullRequestRun("49", sha, read)).toBeUndefined();

    read.mockReturnValue(["48\t1201", "49\t1200"].join("\n"));

    expect(releasePullRequestRun("49", sha, read)).toBe("1200");
    expect(read).toHaveBeenLastCalledWith(
      "gh",
      expect.arrayContaining([
        "repos/{owner}/{repo}/actions/workflows/ci.yml/runs",
        "head_sha=integration-tip",
        "event=pull_request",
        "branch=integration",
      ]),
    );
  });
});
