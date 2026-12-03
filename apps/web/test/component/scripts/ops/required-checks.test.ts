// `mise run ops:required-checks` says what to change when branch protection
// on integration or main doesn't require every workflow job
// (scripts/ops/required-checks.ts).
import { describe, expect, test } from "vitest";
import {
  type BranchProtection,
  requiredCheckProblems,
  type Workflows,
} from "../../../../../../scripts/ops/required-checks.ts";

const GITHUB_ACTIONS = 15_368;

const CI = `name: CI
on:
  pull_request:
jobs:
  lint:
    name: lint
    runs-on: ubuntu-latest
  test-fast:
    name: test-fast
    runs-on: ubuntu-latest
  test:
    name: test
    needs: [lint, test-fast]
    runs-on: ubuntu-latest
`;

const PREVIEW = `name: Integration preview
jobs:
  preview:
    name: preview
    steps:
      - run: echo
`;

const AUDIT = `name: Dependency audit
on:
  schedule:
    - cron: '23 10 * * *'
jobs:
  npm-audit:
    name: npm-audit
    runs-on: ubuntu-latest
`;

const WORKFLOWS: Workflows = { ci: CI, preview: PREVIEW, audit: AUDIT };

function protection(
  names: readonly string[],
  enforceAdmins = true,
): BranchProtection {
  return {
    strict: false,
    enforceAdmins,
    checks: names.map((context) => ({ context, appId: GITHUB_ACTIONS })),
  };
}

function complete(): Map<string, BranchProtection> {
  return new Map([
    ["integration", protection(["lint", "test-fast", "test"], false)],
    ["main", protection(["lint", "test-fast", "test", "preview"])],
  ]);
}

describe("required checks", () => {
  test("branch protection that requires every job has no problems", () => {
    expect(requiredCheckProblems(WORKFLOWS, complete())).toStrictEqual([]);
  });

  test("a job that a branch doesn't require is named with the fix", () => {
    const branches = complete();
    branches.set("integration", protection(["lint", "test"]));
    const [problem, ...rest] = requiredCheckProblems(WORKFLOWS, branches);

    expect(rest).toStrictEqual([]);
    expect(problem).toContain("`integration`");
    expect(problem).toContain("doesn't require `test-fast`");
    expect(problem).toContain(
      "branches/integration/protection/required_status_checks",
    );
    expect(problem).toContain('{"context":"test-fast","app_id":15368}');
  });

  test("main must require the preview job too", () => {
    const branches = complete();
    branches.set("main", protection(["lint", "test-fast", "test"]));
    const [problem] = requiredCheckProblems(WORKFLOWS, branches);

    expect(problem).toContain("`main`");
    expect(problem).toContain("doesn't require `preview`");
  });

  test("a check from another app doesn't count as required", () => {
    const branches = complete();
    branches.set("integration", {
      ...protection(["lint", "test"]),
      checks: [
        ...protection(["lint", "test"]).checks,
        { context: "test-fast", appId: 1 },
      ],
    });
    const [problem] = requiredCheckProblems(WORKFLOWS, branches);

    expect(problem).toContain(
      "doesn't require `test-fast` from GitHub Actions",
    );
    expect(problem).toContain("`test-fast` (app 1)");
  });

  test("a required check that no job reports is named", () => {
    const branches = complete();
    branches.set(
      "integration",
      protection(["lint", "test-fast", "test", "test-old"]),
    );
    const [problem] = requiredCheckProblems(WORKFLOWS, branches);

    expect(problem).toContain("requires `test-old` (app 15368)");
  });

  test("a job that the test gate doesn't need is named", () => {
    const ci = CI.replace("needs: [lint, test-fast]", "needs: [lint]");
    const problems = requiredCheckProblems({ ...WORKFLOWS, ci }, complete());

    expect(problems).toStrictEqual([
      expect.stringContaining("The CI `test` job doesn't need `test-fast`"),
    ]);
  });

  test("an advisory job is neither required nor needed by the test gate", () => {
    const ci = `${CI}  test-quarantined:
    continue-on-error: true
    runs-on: ubuntu-latest
`;

    expect(
      requiredCheckProblems({ ...WORKFLOWS, ci }, complete()),
    ).toStrictEqual([]);

    const branches = complete();
    branches.set(
      "integration",
      protection(["lint", "test-fast", "test", "test-quarantined"]),
    );
    const [problem] = requiredCheckProblems({ ...WORKFLOWS, ci }, branches);

    expect(problem).toContain("requires `test-quarantined` (app 15368)");
  });

  test("branch protection should drop an audit check left over from the PR path", () => {
    const branches = complete();
    branches.set(
      "integration",
      protection(["lint", "test-fast", "test", "npm-audit"]),
    );
    const [problem] = requiredCheckProblems(WORKFLOWS, branches);

    expect(problem).toContain(
      "requires `npm-audit` (app 15368), which runs in the standalone dependency audit.",
    );
    expect(problem).not.toContain('"context":"npm-audit"');
  });

  test("admins who can bypass main are a problem", () => {
    const branches = complete();
    branches.set(
      "main",
      protection(["lint", "test-fast", "test", "preview"], false),
    );

    expect(requiredCheckProblems(WORKFLOWS, branches)).toStrictEqual([
      expect.stringContaining("branches/main/protection/enforce_admins"),
    ]);
  });
});
