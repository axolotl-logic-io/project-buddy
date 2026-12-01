// CI fails while a quarantined test's issue is closed or missing, so a
// fixed flake leaves quarantine (scripts/test-env/quarantine-issues.ts).
import { expect, test } from "vitest";
import {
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

test("passes while every issue is open", async () => {
  expect(await issueProblems([quarantined(OPEN)], stateOf)).toEqual([]);
});

test("names a closed issue and a missing one", async () => {
  expect(
    await issueProblems(
      [quarantined(OPEN), quarantined(CLOSED), quarantined(MISSING)],
      stateOf,
    ),
  ).toEqual([
    "test/x.test.ts > flaky: issue #2 is closed. If its flake is fixed, remove the test's quarantine tag and its entry in test/quarantine.mts; if not, reopen the issue.",
    "test/x.test.ts > flaky: issue #3 doesn't exist. Give the open issue about its flake.",
  ]);
});
