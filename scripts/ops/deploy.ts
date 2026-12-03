// `mise run deploy`: releases integration to production, the way
// docs/project-practices.md describes. It reads only origin's branches, so
// the checkout and its working tree stay as they are.
//
// 1. Stops when main holds content integration lacks, or when there is
//    nothing to release.
// 2. Waits for CI and Integration preview on integration's head, and stops if
//    either fails.
// 3. Lists the new migrations and flags changes that may break the old build,
//    and lists the tests quarantined on pull requests into integration.
// 4. Opens the integration-to-main release PR, or updates the open one, and
//    lists its changes and release checks.
// 5. Waits for the PR's required checks, merges it, and follows the Release
//    workflow, which closes production for migration and verification.
//    If a new integration head supersedes a cancelled PR run, repeats the checks
//    for that head before merging.
//
// `mise run deploy --dry-run` stops after step 3 and prints the PR it would open.
// Needs `gh auth login` with rights to merge into main.
import { execFileSync } from "node:child_process";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";
import { classifyMigrations, type Migration } from "./release-migrations.ts";
import { quarantinedTestsAt, quarantineLines } from "./release-quarantine.ts";

const MAIN = "origin/main";
const INTEGRATION = "origin/integration";
const PRODUCTION_URL = "https://buddy.axolotl-logic.io";
// The workflows that must pass on integration's head before a release.
const INTEGRATION_WORKFLOWS = ["CI", "Integration preview"];
// The workflow that also runs on the release PR itself.
const PULL_REQUEST_WORKFLOW = "ci.yml";
const RELEASE_WORKFLOW = "release.yml";
const MIGRATIONS = "apps/web/drizzle";
const SQL_EXTENSION = /\.sql$/u;
// The PR a first-parent commit came from: "Merge pull request #12 from ..."
// or "Title (#12)".
const PR_NUMBER = /#(?<number>\d+)/u;
const SHORT_SHA_LENGTH = 8;
// How long to wait for GitHub to list the checks or runs a push starts.
const APPEAR_TRIES = 30;
const APPEAR_PAUSE_MS = 10_000;
const MAX_HEAD_CHANGES = 3;

class Stop extends Error {}

function shortSha(sha: string): string {
  return sha.slice(0, SHORT_SHA_LENGTH);
}

function output(command: string, args: readonly string[]): string {
  return execFileSync(command, args, { encoding: "utf8" }).trim();
}

// Runs a command with its output on the terminal, and throws if it fails.
function follow(command: string, args: readonly string[]): void {
  execFileSync(command, args, { stdio: "inherit" });
}

function succeeds(command: string, args: readonly string[]): boolean {
  try {
    execFileSync(command, args, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

interface Run {
  readonly databaseId: number;
  readonly workflowName: string;
  readonly status: string;
  readonly conclusion: string;
}

function isRun(value: unknown): value is Run {
  return (
    typeof value === "object" &&
    value !== null &&
    "databaseId" in value &&
    typeof value.databaseId === "number" &&
    "workflowName" in value &&
    typeof value.workflowName === "string" &&
    "status" in value &&
    typeof value.status === "string" &&
    "conclusion" in value &&
    typeof value.conclusion === "string"
  );
}

function runsFor(sha: string, filters: readonly string[]): Run[] {
  const runs: unknown = JSON.parse(
    output("gh", [
      "run",
      "list",
      "--commit",
      sha,
      "--limit",
      "20",
      ...filters,
      "--json",
      "databaseId,workflowName,status,conclusion",
    ]),
  );
  if (!(Array.isArray(runs) && runs.every(isRun))) {
    throw new Stop("GitHub returned an invalid workflow run list.");
  }
  return runs;
}

// A nonzero watch exit can mean cancellation, failure or a CLI error.
function watchConclusion(id: string, what: string): string {
  say(`Waiting for ${what}...`);
  if (succeeds("gh", ["run", "watch", id, "--exit-status"])) {
    return "success";
  }
  const conclusion = output("gh", [
    "run",
    "view",
    id,
    "--json",
    "conclusion",
    "--jq",
    ".conclusion // empty",
  ]);
  if (!conclusion) {
    throw new Stop(`Could not watch ${what}. See: gh run view ${id}`);
  }
  return conclusion;
}

function requireSuccess(conclusion: string, id: string, what: string): void {
  if (conclusion !== "success") {
    throw new Stop(`${what} ended ${conclusion}. See: gh run view ${id}`);
  }
}

// Waits for a workflow run to finish, and stops unless it passed.
function awaitRun(run: Run, what: string): void {
  const id = String(run.databaseId);
  let { conclusion } = run;
  if (run.status !== "completed") {
    conclusion = watchConclusion(id, what);
  }
  requireSuccess(conclusion, id, what);
}

function checkDivergence(sha: string): void {
  const base = output("git", ["merge-base", MAIN, sha]);
  if (!succeeds("git", ["diff", "--quiet", base, MAIN])) {
    throw new Stop(
      "main holds content integration lacks. Merge main into integration first.",
    );
  }
}

async function checkIntegration(sha: string): Promise<void> {
  // gh lists the newest run first. The push CI and the release PR CI share a
  // head SHA, but both must pass.
  for (let tries = 0; tries < APPEAR_TRIES; tries += 1) {
    const runs = runsFor(sha, ["--event", "push"]);
    const required = INTEGRATION_WORKFLOWS.map((workflow) =>
      runs.find((run) => run.workflowName === workflow),
    );
    if (required.every((run) => run !== undefined)) {
      for (const run of required) {
        awaitRun(run, `${run.workflowName} on integration`);
      }
      return;
    }
    await sleep(APPEAR_PAUSE_MS);
  }
  throw new Stop(
    `GitHub never listed all integration workflows on ${sha}: ${INTEGRATION_WORKFLOWS.join(", ")}.`,
  );
}

function newMigrations(sha: string): Migration[] {
  const changed = output("git", [
    "diff",
    "--name-status",
    MAIN,
    sha,
    "--",
    `${MIGRATIONS}/*.sql`,
  ]);
  const migrations: Migration[] = [];
  for (const line of changed.split("\n").filter(Boolean)) {
    const [status, path] = line.split("\t");
    if (status !== "A" || !path) {
      throw new Stop(
        `Release migrations must be new files, but ${path ?? "(no path)"} is ${status ?? "(no status)"}. Release it by hand.`,
      );
    }
    const name = path.slice(MIGRATIONS.length + 1).replace(SQL_EXTENSION, "");
    migrations.push({
      name,
      sql: output("git", ["show", `${sha}:${path}`]),
    });
  }
  return migrations;
}

function migrationLines(migrations: readonly Migration[]): string[] {
  const classified = classifyMigrations(migrations);
  if (classified.length === 0) {
    return ["- Migrations: none."];
  }
  return classified.map((migration) => {
    if (migration.needsReview.length > 0) {
      return `- Migration \`${migration.name}\` may break the previous build. Review data changes and recovery before merging.`;
    }
    return `- Migration \`${migration.name}\` is additive: it ${migration.additive.join(", ")}.`;
  });
}

// The release's changes: each first-parent commit on integration since main,
// named by its PR's title when it came from one.
function changeLines(sha: string): string[] {
  const subjects = output("git", [
    "log",
    "--first-parent",
    "--reverse",
    "--format=%s",
    `${MAIN}..${sha}`,
  ]);
  return subjects
    .split("\n")
    .filter(Boolean)
    .map((subject) => {
      const { number } = PR_NUMBER.exec(subject)?.groups ?? {};
      if (!number) {
        return `- ${subject}`;
      }
      const title = output("gh", [
        "pr",
        "view",
        number,
        "--json",
        "title",
        "--jq",
        ".title",
      ]);
      return `- ${title} (#${number}).`;
    });
}

function releaseBody(
  sha: string,
  migrations: readonly string[],
  quarantine: readonly string[],
): string {
  return [
    "Merges `integration` into `main`.",
    "",
    "## Changes",
    "",
    ...changeLines(sha),
    "",
    "## Release checks",
    "",
    "- Branch divergence: `main` holds only merge commits that integration already contains; no content differs.",
    `- Integration checks: ${INTEGRATION_WORKFLOWS.join(" and ")} passed on ${shortSha(sha)}.`,
    ...migrations,
    ...quarantine,
    "",
    "Opened by `mise run deploy`.",
  ].join("\n");
}

// Opens the release PR, or updates the open one, and returns its number.
function openReleasePr(title: string, body: string): string {
  const open = output("gh", [
    "pr",
    "list",
    "--base",
    "main",
    "--head",
    "integration",
    "--state",
    "open",
    "--json",
    "number",
    "--jq",
    ".[0].number // empty",
  ]);
  if (open) {
    follow("gh", ["pr", "edit", open, "--title", title, "--body", body]);
    return open;
  }
  const url = output("gh", [
    "pr",
    "create",
    "--base",
    "main",
    "--head",
    "integration",
    "--title",
    title,
    "--body",
    body,
  ]);
  return url.split("/").at(-1) ?? url;
}

// The checks main's branch protection requires, such as lint, test and
// preview.
function requiredCheckNames(): string[] {
  return output("gh", [
    "api",
    "repos/{owner}/{repo}/branches/main/protection/required_status_checks",
    "--jq",
    ".contexts[]",
  ])
    .split("\n")
    .filter(Boolean);
}

// Whether GitHub lists every required check on the PR yet. Until it lists
// one, `gh pr checks` fails with "no checks reported"; until it lists them
// all, watching would end before the missing ones run.
function listsRequiredChecks(pr: string, names: readonly string[]): boolean {
  try {
    const listed = output("gh", [
      "pr",
      "checks",
      pr,
      "--required",
      "--json",
      "name",
      "--jq",
      ".[].name",
    ]).split("\n");
    return names.every((name) => listed.includes(name));
  } catch {
    return false;
  }
}

// The release PR's CI run for this head. GitHub can also list CI runs for
// other pull requests from the same commit.
function releasePullRequestRun(
  pr: string,
  sha: string,
  read: typeof output = output,
): string | undefined {
  const runs = read("gh", [
    "api",
    "--method",
    "GET",
    `repos/{owner}/{repo}/actions/workflows/${PULL_REQUEST_WORKFLOW}/runs`,
    "-f",
    `head_sha=${sha}`,
    "-f",
    "event=pull_request",
    "-f",
    "branch=integration",
    "--paginate",
    "--jq",
    '.workflow_runs[] | .id as $id | .pull_requests[] | select(.base.ref == "main") | [.number, $id] | @tsv',
  ]);
  for (const line of runs.split("\n")) {
    const [number, id] = line.split("\t");
    if (number === pr) {
      return id;
    }
  }
  return undefined;
}

// Returns a replacement head only when cancellation superseded the run.
async function awaitReleaseCi(
  pr: string,
  sha: string,
): Promise<string | undefined> {
  for (let tries = 0; tries < APPEAR_TRIES; tries += 1) {
    const run = releasePullRequestRun(pr, sha);
    if (run !== undefined) {
      const what = `CI on release PR #${pr} at ${shortSha(sha)}`;
      const conclusion = watchConclusion(run, what);
      if (conclusion === "cancelled") {
        const head = output("gh", [
          "pr",
          "view",
          pr,
          "--json",
          "headRefOid",
          "--jq",
          ".headRefOid",
        ]);
        if (head && head !== sha) {
          return head;
        }
      }
      requireSuccess(conclusion, run, what);
      return undefined;
    }
    await sleep(APPEAR_PAUSE_MS);
  }
  throw new Stop(`GitHub never listed CI on release PR #${pr} at ${sha}.`);
}

async function awaitRequiredChecks(pr: string): Promise<void> {
  say(`Waiting for the required checks on #${pr}...`);
  const names = requiredCheckNames();
  for (let tries = 0; tries < APPEAR_TRIES; tries += 1) {
    if (listsRequiredChecks(pr, names)) {
      const args = ["pr", "checks", pr, "--required", "--watch", "--fail-fast"];
      if (succeeds("gh", args)) {
        return;
      }
      throw new Stop(
        `#${pr}'s required checks did not pass. See: gh pr checks ${pr}`,
      );
    }
    await sleep(APPEAR_PAUSE_MS);
  }
  throw new Stop(
    `GitHub never listed all of the required checks on #${pr}: ${names.join(", ")}.`,
  );
}

async function followRelease(mergeSha: string): Promise<void> {
  for (let tries = 0; tries < APPEAR_TRIES; tries += 1) {
    const [run] = runsFor(mergeSha, ["--workflow", RELEASE_WORKFLOW]);
    if (run) {
      awaitRun(run, "the production release");
      return;
    }
    await sleep(APPEAR_PAUSE_MS);
  }
  throw new Stop(
    `No Release run started for ${mergeSha}. See the Actions tab.`,
  );
}

async function deploy(dryRun: boolean): Promise<void> {
  follow("git", ["fetch", "--quiet", "origin", "main", "integration"]);
  let sha = output("git", ["rev-parse", INTEGRATION]);
  const title = `Release ${new Date().toISOString().slice(0, 10)}`;
  for (let changes = 0; changes <= MAX_HEAD_CHANGES; changes += 1) {
    checkDivergence(sha);
    if (succeeds("git", ["diff", "--quiet", MAIN, sha])) {
      say("Nothing to release: main already holds integration's content.");
      return;
    }
    await checkIntegration(sha);
    const migrations = migrationLines(newMigrations(sha));
    const quarantine = quarantineLines(await quarantinedTestsAt(sha));
    const body = releaseBody(sha, migrations, quarantine);
    if (dryRun) {
      say(`${title}\n\n${body}`);
      return;
    }
    const pr = openReleasePr(title, body);
    const next = await awaitReleaseCi(pr, sha);
    if (next === undefined) {
      await awaitRequiredChecks(pr);
      follow("gh", ["pr", "merge", pr, "--merge", "--match-head-commit", sha]);
      const mergeSha = output("gh", [
        "pr",
        "view",
        pr,
        "--json",
        "mergeCommit",
        "--jq",
        ".mergeCommit.oid",
      ]);
      await followRelease(mergeSha);
      say(`Released ${shortSha(sha)} to ${PRODUCTION_URL}`);
      return;
    }
    say(`integration moved (${shortSha(sha)} → ${shortSha(next)}).`);
    if (changes === MAX_HEAD_CHANGES) {
      throw new Stop(
        `Reached the limit of ${MAX_HEAD_CHANGES.toString(10)} integration head changes while waiting for release CI.`,
      );
    }
    follow("git", ["fetch", "--quiet", "origin", "main", "integration"]);
    sha = next;
  }
}

// The arguments, which may only be --dry-run. Anything else stops before any
// change, so a mistyped flag never releases.
function isDryRun(args: readonly string[]): boolean {
  const unknown = args.filter((arg) => arg !== "--dry-run");
  if (unknown.length > 0) {
    throw new Stop(`Unknown arguments: ${unknown.join(" ")}`);
  }
  return args.length > 0;
}

if (import.meta.main) {
  try {
    await deploy(isDryRun(process.argv.slice(2)));
  } catch (error) {
    if (error instanceof Stop) {
      process.stderr.write(`mise run deploy stopped: ${error.message}\n`);
      process.exitCode = 1;
    } else {
      throw error;
    }
  }
}

export { releasePullRequestRun };
