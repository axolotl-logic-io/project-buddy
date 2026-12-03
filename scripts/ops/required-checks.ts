// `mise run ops:required-checks`: compares the jobs in the CI and
// Integration preview workflows with the checks that branch protection
// requires on integration and main, and says what to change. It reads the
// protection with gh and changes nothing.
//
// Each branch should require every CI job from GitHub Actions, and main
// should also require each Integration preview job. The CI `test` job should
// need every other CI job, and main should apply its protection to admins.
// A job with `continue-on-error: true` is advisory: it can't fail the
// workflow, so no branch requires it and the `test` job doesn't need it.
import { readFile } from "node:fs/promises";
import process from "node:process";
import { createSubprocesses } from "../../apps/web/scripts/subprocesses.mts";
import { BRANCH_PROTECTION_BUDGET } from "../subprocess-budgets.ts";

// The GitHub Actions app, which reports every workflow job's check.
const GITHUB_ACTIONS = 15_368;
// The CI job that fails unless every other CI job succeeds.
const GATE = "test";
const CI = ".github/workflows/ci.yml";
const AUDIT = ".github/workflows/dependency-audit.yml";
const PREVIEW = ".github/workflows/integration.yml";
const REPOSITORY = "repos/{owner}/{repo}";

const LINES = /\r?\n/u;
const JOBS_KEY = /^jobs:\s*$/u;
const TOP_LEVEL_KEY = /^\S/u;
const JOB_KEY = /^ {2}(?<id>[\w-]+):\s*$/u;
const JOB_NAME = /^ {4}name:\s*(?<name>\S.*?)\s*$/u;
const JOB_NEEDS = /^ {4}needs:\s*\[(?<needs>[^\]]*)\]\s*$/u;
const JOB_ADVISORY = /^ {4}continue-on-error:\s*true\s*$/u;
const QUOTES = /^["']|["']$/gu;
// A branch protection response as lines: "STRICT ENFORCE_ADMINS", then
// "APP_ID CONTEXT" for each required check.
const PROTECTION_LINES = [
  '"\\(.required_status_checks.strict // false) \\(.enforce_admins.enabled // false)"',
  '((.required_status_checks.checks // [])[] | "\\(.app_id // 0) \\(.context)")',
].join(", ");

interface RequiredCheck {
  readonly context: string;
  readonly appId: number;
}

interface BranchProtection {
  readonly strict: boolean;
  readonly checks: readonly RequiredCheck[];
  readonly enforceAdmins: boolean;
}

interface Workflows {
  // .github/workflows/ci.yml
  readonly ci: string;
  // .github/workflows/integration.yml
  readonly preview: string;
  // .github/workflows/dependency-audit.yml
  readonly audit: string;
}

interface Job {
  readonly name: string;
  readonly needs: readonly string[];
  // Whether the job has `continue-on-error: true`, so it can't fail the run.
  readonly advisory: boolean;
}

function unquoted(value: string): string {
  return value.trim().replaceAll(QUOTES, "");
}

// The lines of a workflow's top-level `jobs` mapping.
function jobLines(workflow: string): string[] {
  const lines = workflow.split(LINES);
  const start = lines.findIndex((line) => JOBS_KEY.test(line));
  if (start === -1) {
    return [];
  }
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => TOP_LEVEL_KEY.test(line));
  if (end === -1) {
    return rest;
  }
  return rest.slice(0, end);
}

// A workflow's jobs by id, each with the check name it reports, the job ids
// it needs and whether it is advisory. Reads the block-style YAML the
// repository's workflows use.
function jobsOf(workflow: string): Map<string, Job> {
  const jobs = new Map<string, Job>();
  let id = "";
  for (const line of jobLines(workflow)) {
    const { id: key } = JOB_KEY.exec(line)?.groups ?? {};
    if (key) {
      id = key;
      jobs.set(id, { name: id, needs: [], advisory: false });
    }
    const current = jobs.get(id);
    const { name } = JOB_NAME.exec(line)?.groups ?? {};
    if (current && name) {
      jobs.set(id, { ...current, name: unquoted(name) });
    }
    const { needs } = JOB_NEEDS.exec(line)?.groups ?? {};
    if (current && needs !== undefined) {
      const list = needs.split(",").map(unquoted).filter(Boolean);
      jobs.set(id, { ...current, needs: list });
    }
    if (current && JOB_ADVISORY.test(line)) {
      jobs.set(id, { ...current, advisory: true });
    }
  }
  return jobs;
}

// The checks of the jobs that can fail the run.
function checkNames(jobs: ReadonlyMap<string, Job>): string[] {
  return [...jobs.values()]
    .filter(({ advisory }) => !advisory)
    .map(({ name }) => name);
}

function listed(names: readonly string[]): string {
  return names.map((name) => `\`${name}\``).join(", ");
}

// What branch protection should require on each branch.
function expectedChecks(workflows: Workflows): Map<string, string[]> {
  const ci = checkNames(jobsOf(workflows.ci));
  const preview = checkNames(jobsOf(workflows.preview));
  return new Map([
    ["integration", ci],
    ["main", [...ci, ...preview]],
  ]);
}

// The command that sets a branch's required checks to the expected ones,
// keeping its `strict` setting, on one line for bash or zsh.
function patchCommand(
  branch: string,
  strict: boolean,
  names: readonly string[],
): string {
  // The API's snake_case names, written out as JSON.
  const checks = names.map(
    (context) =>
      `{"context":${JSON.stringify(context)},"app_id":${GITHUB_ACTIONS}}`,
  );
  const body = `{"strict":${JSON.stringify(strict)},"checks":[${checks.join(",")}]}`;
  return `  gh api --method PATCH ${REPOSITORY}/branches/${branch}/protection/required_status_checks --input - <<< '${body}'`;
}

// The differences between the workflows and branch protection, each with
// what to change; empty when they agree.
function requiredCheckProblems(
  workflows: Workflows,
  protection: ReadonlyMap<string, BranchProtection>,
): string[] {
  const problems: string[] = [];
  const auditChecks = checkNames(jobsOf(workflows.audit));
  const ciJobs = jobsOf(workflows.ci);
  const gate = ciJobs.get(GATE);
  if (gate) {
    const unneeded = [...ciJobs]
      .filter(
        ([id, { advisory }]) =>
          id !== GATE && !advisory && !gate.needs.includes(id),
      )
      .map(([id]) => id);
    if (unneeded.length > 0) {
      problems.push(
        `The CI \`${GATE}\` job doesn't need ${listed(unneeded)}. Add them to its \`needs\` and its result check in ${CI}.`,
      );
    }
  } else {
    problems.push(
      `${CI} has no \`${GATE}\` job to check that every other job succeeded.`,
    );
  }
  for (const [branch, expected] of expectedChecks(workflows)) {
    const rules = protection.get(branch) ?? {
      strict: false,
      checks: [],
      enforceAdmins: false,
    };
    const fromActions = rules.checks
      .filter(({ appId }) => appId === GITHUB_ACTIONS)
      .map(({ context }) => context);
    const missing = expected.filter((name) => !fromActions.includes(name));
    const unknown = rules.checks.filter(
      ({ context, appId }) =>
        appId !== GITHUB_ACTIONS || !expected.includes(context),
    );
    if (missing.length > 0 || unknown.length > 0) {
      const parts = [`\`${branch}\` branch protection:`];
      if (missing.length > 0) {
        parts.push(`  doesn't require ${listed(missing)} from GitHub Actions.`);
      }
      if (unknown.length > 0) {
        for (const { context, appId } of unknown) {
          const check = `\`${context}\` (app ${appId})`;
          if (appId === GITHUB_ACTIONS && auditChecks.includes(context)) {
            parts.push(
              `  requires ${check}, which runs in the standalone dependency audit.`,
            );
          } else {
            parts.push(
              `  requires ${check}, which no required workflow job reports.`,
            );
          }
        }
      }
      parts.push(
        "  To require exactly the workflow jobs, run:",
        patchCommand(branch, rules.strict, expected),
      );
      problems.push(parts.join("\n"));
    }
    if (branch === "main" && !rules.enforceAdmins) {
      problems.push(
        `Admins can bypass \`main\`'s branch protection. To stop them, run:\n  gh api --method POST ${REPOSITORY}/branches/main/protection/enforce_admins`,
      );
    }
  }
  return problems;
}

// A branch's protection, read through gh. gh reports a branch without
// protection, or a failed request, on stderr, and the script stops.
async function protectionOf(
  branch: string,
): Promise<BranchProtection | undefined> {
  const subprocess = createSubprocesses(BRANCH_PROTECTION_BUDGET);
  const { status, stdout, stderr } = await subprocess.run(
    "gh",
    [
      "api",
      `${REPOSITORY}/branches/${branch}/protection`,
      "--jq",
      PROTECTION_LINES,
    ],
    { allowFailure: true },
  );
  if (stderr !== "") {
    process.stderr.write(stderr);
  }
  if (status !== 0) {
    process.stderr.write(`Couldn't read \`${branch}\`'s branch protection.\n`);
    return undefined;
  }
  const [settings = "", ...checks] = stdout.split(LINES).filter(Boolean);
  const [strict, enforceAdmins] = settings.split(" ");
  return {
    strict: strict === "true",
    enforceAdmins: enforceAdmins === "true",
    checks: checks.map((line) => {
      const [appId = "", ...context] = line.split(" ");
      return { appId: Number(appId), context: context.join(" ") };
    }),
  };
}

async function main(): Promise<void> {
  const [ci, audit, preview] = await Promise.all([
    readFile(CI, "utf8"),
    readFile(AUDIT, "utf8"),
    readFile(PREVIEW, "utf8"),
  ]);
  const workflows = { ci, audit, preview };
  const branches = [...expectedChecks(workflows).keys()];
  const results = await Promise.all(
    branches.map(async (branch) => ({
      branch,
      settings: await protectionOf(branch),
    })),
  );
  const protection = new Map<string, BranchProtection>();
  for (const { branch, settings } of results) {
    if (settings === undefined) {
      process.exitCode = 1;
      return;
    }
    protection.set(branch, settings);
  }
  const problems = requiredCheckProblems(workflows, protection);
  if (problems.length === 0) {
    process.stdout.write(
      "Branch protection matches the required jobs on integration and main.\n",
    );
    return;
  }
  process.stdout.write(`${problems.join("\n\n")}\n`);
  process.exitCode = 1;
}

if (import.meta.main) {
  await main();
}

export type { BranchProtection, Workflows };
export { requiredCheckProblems };
