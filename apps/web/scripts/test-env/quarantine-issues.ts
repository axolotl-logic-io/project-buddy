// Checks that each quarantined test's issue (test/quarantine.mts) is still
// open, so a test leaves quarantine when its flake's issue closes. CI's
// `test` job runs it with a GITHUB_TOKEN that can read issues. To run it
// yourself:
//
//   GITHUB_REPOSITORY=axolotl-logic-io/project-buddy GITHUB_TOKEN="$(gh auth token)" \
//     node scripts/test-env/quarantine-issues.ts
import process from "node:process";
import { z } from "zod";
import {
  QUARANTINED_TESTS,
  type QuarantinedTest,
} from "../../test/quarantine.mts";

type IssueState = "open" | "closed" | "missing";

const ISSUE = z.object({ state: z.enum(["open", "closed"]) }).loose();
const NOT_FOUND = 404;

// What is wrong with the entries' issues, given each issue's state; empty
// when every issue is open.
async function issueProblems(
  entries: readonly QuarantinedTest[],
  stateOf: (issue: number) => Promise<IssueState>,
): Promise<string[]> {
  const problems: string[] = [];
  const states = await Promise.all(entries.map(({ issue }) => stateOf(issue)));
  for (const [index, { file, test, issue }] of entries.entries()) {
    const state = states[index];
    if (state === "closed") {
      problems.push(
        `${file} > ${test}: issue #${issue.toString(10)} is closed. If its flake is fixed, remove the test's quarantine tag and its entry in test/quarantine.mts; if not, reopen the issue.`,
      );
    } else if (state === "missing") {
      problems.push(
        `${file} > ${test}: issue #${issue.toString(10)} doesn't exist. Give the open issue about its flake.`,
      );
    }
  }
  return problems;
}

async function gitHubIssueState(
  issue: number,
  request: typeof fetch = fetch,
): Promise<IssueState> {
  const {
    GITHUB_API_URL: api = "https://api.github.com",
    GITHUB_REPOSITORY: repository = "",
    GITHUB_TOKEN: token = "",
  } = process.env;
  if (repository === "" || token === "") {
    throw new Error(
      "Set GITHUB_REPOSITORY and a GITHUB_TOKEN that can read its issues",
    );
  }
  const response = await request(
    `${api}/repos/${repository}/issues/${issue.toString(10)}`,
    {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
      },
    },
  );
  if (response.status === NOT_FOUND) {
    return "missing";
  }
  if (!response.ok) {
    throw new Error(
      `GitHub answered ${response.status.toString(10)} for issue #${issue.toString(10)}`,
    );
  }
  const issueData = ISSUE.parse(await response.json());
  if ("pull_request" in issueData) {
    throw new Error(
      `GitHub #${issue.toString(10)} is a pull request. Give the open issue about its flake.`,
    );
  }
  return issueData.state;
}

async function main(): Promise<void> {
  if (QUARANTINED_TESTS.length === 0) {
    process.stdout.write("No test is quarantined.\n");
    return;
  }
  const problems = await issueProblems(QUARANTINED_TESTS, gitHubIssueState);
  if (problems.length > 0) {
    process.stderr.write(`${problems.join("\n")}\n`);
    process.exitCode = 1;
    return;
  }
  const issues = QUARANTINED_TESTS.map(({ issue }) => `#${issue.toString(10)}`);
  process.stdout.write(
    `Every quarantined test's issue is open: ${[...new Set(issues)].join(", ")}.\n`,
  );
}

if (import.meta.main) {
  await main();
}

export type { IssueState };
export { gitHubIssueState, issueProblems };
