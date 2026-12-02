import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { describe, expect, test } from "vitest";
import { scratchDirectory } from "../../../support/scratch-directory.mts";
import { subprocesses } from "../../../support/subprocess-test-kit.mts";
import { REPOSITORY_TEST_BUDGET } from "../../../support/test-timeouts.mts";

const EXECUTABLE = 0o755;
const SHA_LENGTH = 40;
const OLD_HEAD: string = "a".repeat(SHA_LENGTH);
const NEW_HEAD: string = "b".repeat(SHA_LENGTH);
const MERGE_SHA: string = "f".repeat(SHA_LENGTH);
const MERGES = /^pr merge .*$/gmu;
const GIT = `#!/bin/sh
set -eu
case "$1 $2" in
  "fetch --quiet") ;;
  "rev-parse origin/integration") cat head ;;
  "merge-base origin/main") echo base ;;
  "diff --quiet") test "$4" = origin/main ;;
  "diff --name-status") ;;
  "show "*) echo "export const QUARANTINED_TESTS = [];" ;;
  "log --first-parent") echo "Example change" ;;
  *) exit 2 ;;
esac
`;

// Each line of 'runs' has a run ID, commit, PR CI conclusion, push CI
// conclusion, and preview conclusion. Watching PR CI can advance the PR.
const GH: string = String.raw`#!/bin/sh
set -eu
printf '%s\n' "$*" >> gh-calls
case "$1 $2" in
  "run list")
    if [ "$4" = "${MERGE_SHA}" ]; then
      echo '[{"databaseId":90,"workflowName":"Release","status":"completed","conclusion":"success"}]'
    else
      awk -v sha="$4" -v kind="$7 $8" '$2 == sha {
        printf "["
        if (kind != "--event push") {
          printf "{\"databaseId\":91,\"workflowName\":\"CI\",\"status\":\"completed\",\"conclusion\":\"success\"},"
        }
        printf "{\"databaseId\":92,\"workflowName\":\"CI\",\"status\":\"completed\",\"conclusion\":\"%s\"},", $4
        printf "{\"databaseId\":93,\"workflowName\":\"Integration preview\",\"status\":\"completed\",\"conclusion\":\"%s\"}]\n", $5
      }' runs
    fi ;;
  "run watch")
    awk -v id="$3" '$1 == id { if (getline) print $2 }' runs > next
    if [ -s next ]; then mv next head; fi
    test "$(awk -v id="$3" '$1 == id { print $3 }' runs)" = success ;;
  "run view") awk -v id="$3" '$1 == id { print $3 }' runs ;;
  "api --method")
    awk -v query="$6" '"head_sha=" $2 == query { printf "49\t%s\n", $1 }' runs ;;
  "api repos/"*) echo test ;;
  "pr list") echo 49 ;;
  "pr edit") ;;
  "pr view")
    case "$5" in
      headRefOid) cat head ;;
      mergeCommit) echo "${MERGE_SHA}" ;;
      *) exit 2 ;;
    esac ;;
  "pr checks")
    case "$5" in
      --json) echo test ;;
      --watch) test "$6" = --fail-fast ;;
      *) exit 2 ;;
    esac ;;
  "pr merge") test "$5 $6" = "--match-head-commit $(cat head)" ;;
  *) exit 2 ;;
esac
`;

interface Head {
  readonly sha: string;
  readonly releaseCi: string;
  readonly pushCi?: string;
  readonly preview?: string;
}

async function simulate(
  first: Head,
  ...replacements: Head[]
): Promise<{
  stdout: string;
  stderr: string;
  status: number | null;
  gh: string;
}> {
  const root = scratchDirectory("buddy-deploy");
  try {
    const heads = [first, ...replacements];
    const runs = heads.map(
      ({ sha, releaseCi, pushCi = "success", preview = "success" }, index) =>
        [index + 1, sha, releaseCi, pushCi, preview].join(" "),
    );
    writeFileSync(join(root, "runs"), `${runs.join("\n")}\n`);
    writeFileSync(join(root, "head"), `${first.sha}\n`);
    writeFileSync(join(root, "git"), GIT, { mode: EXECUTABLE });
    writeFileSync(join(root, "gh"), GH, { mode: EXECUTABLE });
    const result = await subprocesses(REPOSITORY_TEST_BUDGET).run(
      process.execPath,
      [resolve("../../scripts/ops/deploy.ts")],
      {
        cwd: root,
        env: { PATH: `${root}:/usr/bin:/bin`, NODE_ENV: "test" },
        allowFailure: true,
      },
    );
    return { ...result, gh: readFileSync(join(root, "gh-calls"), "utf8") };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const superseded: Head = { sha: OLD_HEAD, releaseCi: "cancelled" };

describe("deployment", () => {
  test("a cancelled release run follows the new head and merges only after its checks pass", async () => {
    const result = await simulate(superseded, {
      sha: NEW_HEAD,
      releaseCi: "success",
    });

    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("integration moved (aaaaaaaa → bbbbbbbb)");
    expect(result.gh).toContain("pr checks 49 --required --watch --fail-fast");
    expect(result.gh.match(MERGES)).toStrictEqual([
      `pr merge 49 --merge --match-head-commit ${NEW_HEAD}`,
    ]);
  });

  test("cancellation at the same head stops the release", async () => {
    const result = await simulate(superseded);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("ended cancelled. See: gh run view 1");
    expect(result.gh).not.toContain("pr merge");
  });

  test("a failed release run stops even when integration advances", async () => {
    const result = await simulate(
      { sha: OLD_HEAD, releaseCi: "failure" },
      { sha: NEW_HEAD, releaseCi: "success" },
    );

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("ended failure. See: gh run view 1");
    expect(result.gh).not.toContain("pr merge");
  });

  test.each([
    [{ pushCi: "failure" }, "CI on integration ended failure"],
    [
      { preview: "cancelled" },
      "Integration preview on integration ended cancelled",
    ],
    [{ releaseCi: "timed_out" }, "ended timed_out. See: gh run view 2"],
  ])(
    "a non-successful check on the replacement head stops the release (%s)",
    async (checks, reason) => {
      const result = await simulate(superseded, {
        sha: NEW_HEAD,
        releaseCi: "success",
        ...checks,
      });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain(reason);
      expect(result.gh).not.toContain("pr merge");
    },
  );

  test("too many successive integration head changes stop the release", async () => {
    const replacements = ["b", "c", "d", "e", "f"].map((digit) => ({
      sha: digit.repeat(SHA_LENGTH),
      releaseCi: "cancelled",
    }));
    const result = await simulate(superseded, ...replacements);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "Reached the limit of 3 integration head changes",
    );
    expect(result.gh).not.toContain("pr merge");
  });
});
