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
//    If integration supersedes a pending or cancelled run, repeats the checks
//    for the replacement head before merging.
//
// `mise run deploy --dry-run` stops after step 3 and prints the PR it would open.
// Needs `gh auth login` with rights to merge into main.
import { execFileSync, spawnSync } from "node:child_process";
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
const WATCH_SLICE_MS = 30_000;
// Allow the longest workflow's job budget (85 minutes) plus queue time.
const WORKFLOW_WAIT_MINUTES = 120;
const MS_PER_MINUTE = 60_000;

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

interface CheckState {
  readonly status: string;
  readonly conclusion: string;
  readonly runId?: string;
}

interface WorkflowRun extends CheckState {
  readonly workflowName: string;
}

function runsFor(sha: string, filters: readonly string[]): WorkflowRun[] {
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
  return runs.map(({ databaseId, workflowName, status, conclusion }) => ({
    runId: String(databaseId),
    workflowName,
    status,
    conclusion,
  }));
}

function readRunState(id: string): CheckState {
  const [status, conclusion = ""] = output("gh", [
    "run",
    "view",
    id,
    "--json",
    "status,conclusion",
    "--jq",
    "[.status, .conclusion] | @tsv",
  ]).split("\t");
  if (!status) {
    throw new Stop(`GitHub returned no status for workflow run ${id}.`);
  }
  return { status, conclusion, runId: id };
}

function integrationHead(): string {
  const [head] = output("git", [
    "ls-remote",
    "--exit-code",
    "origin",
    "refs/heads/integration",
  ]).split("\t");
  if (!head) {
    throw new Stop("Git did not report an integration head.");
  }
  return head;
}

// Waits for the selected checks on one commit. Returns a replacement head
// when an unfinished or cancelled check has been superseded.
async function waitForWorkflow(
  sha: string,
  what: string,
  find: () => CheckState | undefined,
  readHead: () => string = integrationHead,
): Promise<string | undefined> {
  let state = find();
  for (let tries = 1; state === undefined; tries += 1) {
    const head = readHead();
    if (head !== sha) {
      return head;
    }
    if (tries >= APPEAR_TRIES) {
      throw new Stop(`GitHub never listed ${what} at ${sha}.`);
    }
    await sleep(APPEAR_PAUSE_MS);
    state = find();
  }

  const deadline = performance.now() + WORKFLOW_WAIT_MINUTES * MS_PER_MINUTE;
  let watchError: string | undefined;
  if (state.status !== "completed") {
    say(`Waiting for ${what}...`);
  }
  for (;;) {
    const { status, conclusion, runId } = state;
    let see = "";
    if (runId !== undefined) {
      see = ` See: gh run view ${runId}`;
    }
    if (
      runId === undefined ||
      status !== "completed" ||
      conclusion === "cancelled"
    ) {
      const head = readHead();
      if (head !== sha) {
        return head;
      }
    }
    if (status === "completed" && conclusion === "success") {
      return undefined;
    }
    if (status === "completed") {
      throw new Stop(
        `${what} ended ${conclusion || "without a conclusion"}.${see}`,
      );
    }
    if (watchError !== undefined) {
      throw new Stop(`${watchError} while ${what} is ${status}.${see}`);
    }

    const remaining = deadline - performance.now();
    if (remaining <= 0) {
      throw new Stop(
        `${what} is still ${status} after ${WORKFLOW_WAIT_MINUTES} minutes.${see}`,
      );
    }
    if (runId === undefined) {
      await sleep(Math.min(APPEAR_PAUSE_MS, remaining));
      state = find() ?? state;
    } else {
      // Limit only the local CLI process so we can check for a newer head.
      const watch = spawnSync("gh", ["run", "watch", runId, "--exit-status"], {
        encoding: "utf8",
        stdio: ["ignore", "ignore", "pipe"],
        timeout: Math.ceil(Math.min(WATCH_SLICE_MS, remaining)),
      });
      if (watch.status === 0) {
        return undefined;
      }
      state = readRunState(runId);
      const { error } = watch;
      if (!(error && "code" in error && error.code === "ETIMEDOUT")) {
        const exit = watch.status ?? watch.signal ?? "without an exit status";
        const detail = error?.message ?? watch.stderr.trim();
        watchError = [`gh run watch exited ${exit}`, detail]
          .filter(Boolean)
          .join(" — ");
      }
    }
  }
}

function checkDivergence(sha: string): void {
  const base = output("git", ["merge-base", MAIN, sha]);
  if (!succeeds("git", ["diff", "--quiet", base, MAIN])) {
    throw new Stop(
      "main holds content integration lacks. Merge main into integration first.",
    );
  }
}

async function checkIntegration(sha: string): Promise<string | undefined> {
  // Push CI and release PR CI share a head SHA, and both must pass.
  for (const workflow of INTEGRATION_WORKFLOWS) {
    const next = await waitForWorkflow(sha, `${workflow} on integration`, () =>
      runsFor(sha, ["--event", "push"]).find(
        (candidate) => candidate.workflowName === workflow,
      ),
    );
    if (next !== undefined) {
      return next;
    }
  }
  return undefined;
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

// The PR's required checks may include checks from other workflows.
function requiredChecks(
  pr: string,
  names: readonly string[],
): CheckState | undefined {
  let listed: string;
  try {
    listed = output("gh", [
      "pr",
      "checks",
      pr,
      "--required",
      "--json",
      "name,bucket",
      "--jq",
      ".[] | [.name, .bucket] | @tsv",
    ]);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("no checks reported")
    ) {
      return undefined;
    }
    throw error;
  }
  const reported = new Set<string>();
  const buckets = new Set<string>();
  for (const line of listed.split("\n")) {
    const [name, bucket] = line.split("\t");
    if (name && bucket && names.includes(name)) {
      reported.add(name);
      buckets.add(bucket);
    }
  }
  if (buckets.has("fail")) {
    return { status: "completed", conclusion: "failure" };
  }
  if (buckets.has("cancel")) {
    return { status: "completed", conclusion: "cancelled" };
  }
  if (names.some((name) => !reported.has(name))) {
    return undefined;
  }
  if (
    [...buckets].every((bucket) => bucket === "pass" || bucket === "skipping")
  ) {
    return { status: "completed", conclusion: "success" };
  }
  return { status: "pending", conclusion: "" };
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

async function releaseHead(
  sha: string,
  title: string,
  dryRun: boolean,
): Promise<string | undefined> {
  checkDivergence(sha);
  if (succeeds("git", ["diff", "--quiet", MAIN, sha])) {
    say("Nothing to release: main already holds integration's content.");
    return undefined;
  }
  const afterIntegration = await checkIntegration(sha);
  if (afterIntegration !== undefined) {
    return afterIntegration;
  }

  const migrations = migrationLines(newMigrations(sha));
  const quarantine = quarantineLines(await quarantinedTestsAt(sha));
  const body = releaseBody(sha, migrations, quarantine);
  const head = integrationHead();
  if (head !== sha) {
    return head;
  }
  if (dryRun) {
    say(`${title}\n\n${body}`);
    return undefined;
  }
  const pr = openReleasePr(title, body);
  const afterReleaseCi = await waitForWorkflow(
    sha,
    `CI on release PR #${pr} at ${shortSha(sha)}`,
    () => {
      const id = releasePullRequestRun(pr, sha);
      if (id === undefined) {
        return;
      }
      return readRunState(id);
    },
  );
  if (afterReleaseCi !== undefined) {
    return afterReleaseCi;
  }

  const names = requiredCheckNames();
  const afterRequired = await waitForWorkflow(
    sha,
    `#${pr}'s required checks`,
    () => requiredChecks(pr, names),
  );
  if (afterRequired !== undefined) {
    return afterRequired;
  }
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
  await waitForWorkflow(
    mergeSha,
    "the production release",
    () => runsFor(mergeSha, ["--workflow", RELEASE_WORKFLOW]).at(0),
    () => mergeSha,
  );
  say(`Released ${shortSha(sha)} to ${PRODUCTION_URL}`);
  return undefined;
}

async function deploy(dryRun: boolean): Promise<void> {
  const title = `Release ${new Date().toISOString().slice(0, 10)}`;
  for (let changes = 0; changes <= MAX_HEAD_CHANGES; changes += 1) {
    follow("git", ["fetch", "--quiet", "origin", "main", "integration"]);
    const sha = output("git", ["rev-parse", INTEGRATION]);
    const next = await releaseHead(sha, title, dryRun);
    if (next === undefined) {
      return;
    }
    say(`integration moved (${shortSha(sha)} → ${shortSha(next)}).`);
    if (changes === MAX_HEAD_CHANGES) {
      throw new Stop(
        `Reached the limit of ${MAX_HEAD_CHANGES} integration head changes while waiting for release checks.`,
      );
    }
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
