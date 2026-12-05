// `mise run ops:required-checks` says what to change when branch protection
// on main doesn't require every workflow job
// (scripts/ops/required-checks.ts).
import { describe, expect, test } from "vitest";
import {
  type BranchProtection,
  requiredCheckProblems,
  type Workflows,
} from "../../../../../../scripts/ops/required-checks.ts";

const GITHUB_ACTIONS = 15_368;

const LINT = `name: Lint
on:
  pull_request:
jobs:
  lint:
    name: lint
    runs-on: ubuntu-latest
`;

const REPOSITORY_TESTS = `name: Repository tests
jobs:
  test-repository:
    runs-on: ubuntu-latest
`;

const PREVIEW = `name: Pull request preview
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

const WORKFLOWS: Workflows = {
  required: [LINT, REPOSITORY_TESTS, PREVIEW],
  audit: AUDIT,
};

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

function complete(): BranchProtection {
  return protection(["lint", "test-repository", "preview"]);
}

describe("required checks", () => {
  test("branch protection that requires every job has no problems", () => {
    expect(requiredCheckProblems(WORKFLOWS, complete())).toStrictEqual([]);
  });

  test("a job that a branch doesn't require is named with the fix", () => {
    const rules = protection(["lint", "preview"]);
    const [problem, ...rest] = requiredCheckProblems(WORKFLOWS, rules);

    expect(rest).toStrictEqual([]);
    expect(problem).toContain("`main`");
    expect(problem).toContain("doesn't require `test-repository`");
    expect(problem).toContain(
      "branches/main/protection/required_status_checks",
    );
    expect(problem).toContain('{"context":"test-repository","app_id":15368}');
  });

  test("main must require the preview job too", () => {
    const rules = protection(["lint", "test-repository"]);
    const [problem] = requiredCheckProblems(WORKFLOWS, rules);

    expect(problem).toContain("`main`");
    expect(problem).toContain("doesn't require `preview`");
  });

  test("a check from another app doesn't count as required", () => {
    const rules = {
      ...complete(),
      checks: [
        ...protection(["lint", "preview"]).checks,
        { context: "test-repository", appId: 1 },
      ],
    };
    const [problem] = requiredCheckProblems(WORKFLOWS, rules);

    expect(problem).toContain(
      "doesn't require `test-repository` from GitHub Actions",
    );
    expect(problem).toContain("`test-repository` (app 1)");
  });

  test("a required check that no job reports is named", () => {
    const rules = protection([
      "lint",
      "test-repository",
      "preview",
      "test-old",
    ]);
    const [problem] = requiredCheckProblems(WORKFLOWS, rules);

    expect(problem).toContain("requires `test-old` (app 15368)");
  });

  test("a required check can cover jobs with matrix-specific names", () => {
    const system = `name: System tests
jobs:
  test-built-site:
    needs: [test-shards]
    runs-on: ubuntu-latest
  test-shards:
    name: shard \${{ matrix.shard }}
    runs-on: ubuntu-latest
`;
    const workflows = {
      ...WORKFLOWS,
      required: [...WORKFLOWS.required, system],
    };

    expect(
      requiredCheckProblems(
        workflows,
        protection(["lint", "test-repository", "test-built-site", "preview"]),
      ),
    ).toStrictEqual([]);
  });

  test("an advisory job is excluded from required checks", () => {
    const repository = `${REPOSITORY_TESTS}  test-advisory:
    continue-on-error: true
    runs-on: ubuntu-latest
`;
    const workflows = {
      ...WORKFLOWS,
      required: [LINT, repository, PREVIEW],
    };

    expect(requiredCheckProblems(workflows, complete())).toStrictEqual([]);

    const rules = protection([
      "lint",
      "test-repository",
      "preview",
      "test-advisory",
    ]);
    const [problem] = requiredCheckProblems(workflows, rules);

    expect(problem).toContain("requires `test-advisory` (app 15368)");
  });

  test("branch protection should drop an audit check left over from the PR path", () => {
    const rules = protection([
      "lint",
      "test-repository",
      "preview",
      "npm-audit",
    ]);
    const [problem] = requiredCheckProblems(WORKFLOWS, rules);

    expect(problem).toContain(
      "requires `npm-audit` (app 15368), which runs in the standalone dependency audit.",
    );
    expect(problem).not.toContain('"context":"npm-audit"');
  });

  test("admins who can bypass main are a problem", () => {
    const rules = { ...complete(), enforceAdmins: false };

    expect(requiredCheckProblems(WORKFLOWS, rules)).toStrictEqual([
      expect.stringContaining("branches/main/protection/enforce_admins"),
    ]);
  });
});
