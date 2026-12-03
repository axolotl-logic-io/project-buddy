import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { describe, expect, test } from "vitest";
import { scratchDirectory } from "../../../support/scratch-directory.mts";
import { subprocesses } from "../../../support/subprocess-test-kit.mts";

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
  "ls-remote --exit-code") printf '%s\trefs/heads/integration\n' "$(cat head)" ;;
  "merge-base origin/main") echo base ;;
  "diff --quiet") test "$4" = origin/main ;;
  "diff --name-status") ;;
  "show "*) echo "export const QUARANTINED_TESTS = [];" ;;
  "log --first-parent") echo "Example change" ;;
  *) exit 2 ;;
esac
`;

// Each line of 'runs' has a run ID, commit, PR CI conclusion, push CI
// conclusion, and preview conclusion. An active run has a status in place
// of its conclusion. Watching can advance integration to the next line.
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
        printf "{\"databaseId\":%d,\"workflowName\":\"CI\",%s},", $1+100, state($4)
        printf "{\"databaseId\":%d,\"workflowName\":\"Integration preview\",%s}]\n", $1+200, state($5)
      }
      function state(value) {
        if (value == "cancelling") value = "in_progress"
        if (value == "queued" || value == "in_progress") {
          return "\"status\":\"" value "\",\"conclusion\":\"\""
        }
        return "\"status\":\"completed\",\"conclusion\":\"" value "\""
      }' runs
    fi ;;
  "run watch")
    awk -v id="$3" '$1 == id || $1+100 == id || $1+200 == id {
      if (getline) print $2
    }' runs > next
    if [ -s next ]; then mv next head; fi
    echo watched > "watched-$3"
    result=$(awk -v id="$3" '$1 == id { print $3 } $1+100 == id { print $4 } $1+200 == id { print $5 }' runs)
    if [ "$result" = in_progress ]; then echo "API connection closed" >&2; fi
    test "$result" = success ;;
  "run view")
    awk -v id="$3" -v fields="$5" '
      BEGIN { watched = ((getline marker < ("watched-" id)) > 0) }
      $1 == id { printState($3, watched) }
      $1+100 == id { printState($4, watched) }
      $1+200 == id { printState($5, watched) }
      function printState(value, watched) {
        if (fields == "conclusion") {
          if (value == "cancelling") print "cancelled"
          else if (value != "queued" && value != "in_progress") print value
          return
        }
        if (!watched && (id == $1 || value == "cancelling")) value = "in_progress"
        if (value == "cancelling") value = "cancelled"
        if (value == "queued" || value == "in_progress") {
          print value
        } else {
          printf "completed\t%s\n", value
        }
      }
    ' runs ;;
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
      --json)
        case "$6" in
          name,bucket) printf 'test\tpass\n' ;;
          name) echo test ;;
          *) exit 2 ;;
        esac ;;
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
    const result = await subprocesses().run(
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
  test("a preview left queued after integration moves releases the checked replacement", async () => {
    const result = await simulate(
      { sha: OLD_HEAD, releaseCi: "success", preview: "queued" },
      { sha: NEW_HEAD, releaseCi: "success" },
    );

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("integration moved (aaaaaaaa → bbbbbbbb)");
    expect(result.gh.match(MERGES)).toStrictEqual([
      `pr merge 49 --merge --match-head-commit ${NEW_HEAD}`,
    ]);
  });

  test("a superseded integration CI run requires passing preview on the replacement head", async () => {
    const result = await simulate(
      { sha: OLD_HEAD, releaseCi: "success", pushCi: "cancelling" },
      { sha: NEW_HEAD, releaseCi: "success", preview: "failure" },
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain("integration moved (aaaaaaaa → bbbbbbbb)");
    expect(result.stderr).toContain(
      "Integration preview on integration ended failure",
    );
    expect(result.gh).not.toContain("pr merge");
  });

  test("a watch CLI error reports the error and the run's current status", async () => {
    const result = await simulate({
      sha: OLD_HEAD,
      releaseCi: "success",
      preview: "in_progress",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("gh run watch exited 1");
    expect(result.stderr).toContain("API connection closed");
    expect(result.stderr).toContain("in_progress");
    expect(result.gh).not.toContain("pr merge");
  });

  test("a cancelled release run follows the new head and merges only after its checks pass", async () => {
    const result = await simulate(superseded, {
      sha: NEW_HEAD,
      releaseCi: "success",
    });

    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("integration moved (aaaaaaaa → bbbbbbbb)");
    expect(result.gh).toContain("pr checks 49 --required --json name,bucket");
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

  test("integration and release workflow waits share the head change limit", async () => {
    const result = await simulate(
      { sha: OLD_HEAD, releaseCi: "success", preview: "queued" },
      { sha: NEW_HEAD, releaseCi: "cancelled" },
      {
        sha: "c".repeat(SHA_LENGTH),
        releaseCi: "success",
        pushCi: "cancelling",
      },
      { sha: "d".repeat(SHA_LENGTH), releaseCi: "cancelled" },
      { sha: "e".repeat(SHA_LENGTH), releaseCi: "success" },
    );

    expect(result.stdout).toContain("integration moved (dddddddd → eeeeeeee)");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "Reached the limit of 3 integration head changes",
    );
    expect(result.gh).not.toContain("pr merge");
  });
});
