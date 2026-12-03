import { describe, expect, test } from "vitest";
import { checkLintFixture } from "./lint-fixtures.ts";

const MESSAGE = "Use waitForWorkflow";

describe("deploy workflow waits", () => {
  test("deploy routes workflow watches through the shared wait", async ({
    signal,
  }) => {
    await expect(
      checkLintFixture(
        {
          rules: ["deploy-workflow-wait"],
          samples: {
            "scripts/ops/deploy.ts": [
              [
                'succeeds("gh", ["run", "watch", id, "--exit-status"]);',
                MESSAGE,
              ],
              ["const args = ['run', 'watch', id];", MESSAGE],
              [
                'succeeds("gh", ["pr", "checks", pr, "--required", "--watch"]);',
                MESSAGE,
              ],
              [
                'async function waitForWorkflow() { spawnSync("gh", ["run", "watch", id, "--exit-status"]); }',
              ],
              ['await waitForWorkflow(sha, "CI", find);'],
              ['output("gh", ["run", "view", id]);'],
            ],
            "scripts/ops/other.ts": [['succeeds("gh", ["run", "watch", id]);']],
          },
        },
        signal,
      ),
    ).resolves.toStrictEqual([]);
  });
});
