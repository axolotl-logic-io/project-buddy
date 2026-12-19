// The CI migration-upgrade job's choice of base: it runs its steps, up to the
// upgrade test, in a PR merge checkout fetched the way the job fetches it,
// with the event's base SHA left at the main commit the PR was opened
// on, and runs the upgrade script from that checkout with a stand-in vitest.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import {
  ensureScratchDirectory,
  scratchDirectory,
} from "../support/scratch-directory.mts";
import { subprocesses } from "../support/subprocess-test-kit.mts";
import {
  at,
  isMapping,
  parseWorkflow,
  stepsOf,
  textAt,
  type YamlMapping,
} from "./release-config-test-kit.ts";

const WORKFLOWS = import.meta.glob<string>(
  "../../../../.github/workflows/migration-upgrade.yml",
  { query: "?raw", import: "default", eager: true },
);
const WORKFLOW = parseWorkflow(
  WORKFLOWS["../../../../.github/workflows/migration-upgrade.yml"] ?? "",
);
const JOB = "migration-upgrade";
const DETECT_STEP = "Detect migration changes";
const UPGRADE_RUN = "mise run //apps/web:test:migration-upgrade";
const UPGRADE_SCRIPT = resolve("scripts/test-migration-upgrade.sh");
const EXECUTABLE = 0o755;
const PULL_REF = "refs/pull/1/merge";
const EXPRESSION = /\$\{\{\s*(?<expression>.+?)\s*\}\}/gu;
const STEP_OUTPUT = /^steps\.(?<id>[\w-]+)\.outputs\.(?<name>[\w-]+)$/u;
const OUTPUT_LINE = /^(?<name>[^=]+)=(?<value>.*)$/u;
// Git reads no user or system settings, such as commit signing.
const GIT_SETTINGS: readonly string[] = [
  "GIT_CONFIG_GLOBAL=/dev/null",
  "GIT_CONFIG_NOSYSTEM=1",
  "GIT_AUTHOR_NAME=Buddy Test",
  "GIT_AUTHOR_EMAIL=buddy@example.test",
  "GIT_COMMITTER_NAME=Buddy Test",
  "GIT_COMMITTER_EMAIL=buddy@example.test",
];

interface Outcome {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

// The job's run up to its upgrade test: the steps' log, the first failure,
// the migration changes it found, and the base it gives the upgrade test.
interface JobRun {
  readonly log: string;
  readonly failure: string | undefined;
  readonly changed: boolean;
  readonly changes: string;
  readonly upgradeBase: string | undefined;
}

let root: string;

async function run(
  cwd: string,
  settings: readonly string[],
  command: readonly string[],
  allowFailure = false,
): Promise<Outcome> {
  return await subprocesses().run(
    "env",
    [...GIT_SETTINGS, ...settings, ...command],
    {
      cwd,
      allowFailure,
    },
  );
}

async function git(cwd: string, ...args: string[]): Promise<string> {
  const { stdout } = await run(cwd, [], ["git", ...args]);
  return stdout.trim();
}

async function commit(
  origin: string,
  message: string,
  files: string[],
): Promise<string> {
  for (const file of files) {
    ensureScratchDirectory(join(origin, file, ".."));
    writeFileSync(join(origin, file), `${message}\n`);
  }
  await git(origin, "add", "--all");
  await git(
    origin,
    "commit",
    "--quiet",
    "--allow-empty",
    `--message=${message}`,
  );
  return await git(origin, "rev-parse", "HEAD");
}

// A repository where a PR was opened on main's commit `opened`, then
// main moved on to `mergedInto`, and GitHub's merge ref merges the PR
// into that. The PR's commit and main's later one change the given
// files.
async function pullRequest(change: { pr: string[]; main: string[] }): Promise<{
  origin: string;
  opened: string;
  mergedInto: string;
}> {
  const origin = join(root, "origin");
  ensureScratchDirectory(origin);
  await git(origin, "init", "--quiet", "--initial-branch=main");
  const opened = await commit(origin, "Start", [
    "apps/web/drizzle/0000_start.sql",
    "README.md",
  ]);
  await git(origin, "switch", "--quiet", "--create", "pr");
  await commit(origin, "PR change", change.pr);
  await git(origin, "switch", "--quiet", "main");
  const mergedInto = await commit(origin, "Main moves", change.main);
  await git(origin, "merge", "--quiet", "--no-ff", "--message=Merge PR", "pr");
  await git(origin, "update-ref", PULL_REF, "HEAD");
  await git(origin, "reset", "--quiet", "--hard", mergedInto);
  return { origin, opened, mergedInto };
}

// The job's step whose key starts with text.
function jobStep(key: "run" | "uses", text: string): YamlMapping {
  const step = stepsOf(WORKFLOW, JOB).find((each) =>
    textAt(each, key).startsWith(text),
  );
  if (step === undefined) {
    throw new Error(`No step of ${JOB} has ${key}: ${text}`);
  }
  return step;
}

// A checkout of ref fetched the way the job's checkout step fetches it.
async function checkout(origin: string, ref: string): Promise<string> {
  const step = jobStep("uses", "actions/checkout@");
  const depth = textAt(step, "with", "fetch-depth");
  const workspace = join(root, "workspace");
  ensureScratchDirectory(workspace);
  await git(workspace, "init", "--quiet");
  await git(
    workspace,
    "fetch",
    "--quiet",
    "--no-tags",
    `--depth=${depth}`,
    `file://${origin}`,
    `+${ref}:refs/remotes/pull/merge`,
  );
  await git(
    workspace,
    "checkout",
    "--quiet",
    "--detach",
    "refs/remotes/pull/merge",
  );
  return workspace;
}

function evaluate(
  text: string,
  baseSha: string,
  outputs: ReadonlyMap<string, ReadonlyMap<string, string>>,
): string {
  return text.replace(EXPRESSION, (_match, expression: string): string => {
    if (expression === "github.event.pull_request.base.sha") {
      return baseSha;
    }
    const { id, name } = STEP_OUTPUT.exec(expression)?.groups ?? {};
    if (id === undefined || name === undefined) {
      throw new Error(`The test can't evaluate \${{ ${expression} }}`);
    }
    return outputs.get(id)?.get(name) ?? "";
  });
}

// The step's environment, the job's and its own, as `name=value` settings.
function settingsOf(
  step: YamlMapping,
  baseSha: string,
  outputs: ReadonlyMap<string, ReadonlyMap<string, string>>,
): string[] {
  const env = {
    ...mappingAt(WORKFLOW, "jobs", JOB, "env"),
    ...mappingAt(step, "env"),
  };
  return Object.keys(env).map(
    (name) => `${name}=${evaluate(textAt(env, name), baseSha, outputs)}`,
  );
}

function mappingAt(mapping: YamlMapping, ...path: string[]): YamlMapping {
  const value = at(mapping, ...path);
  if (isMapping(value)) {
    return value;
  }
  return {};
}

function outputsOf(file: string): Map<string, string> {
  const outputs = new Map<string, string>();
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const { name, value } = OUTPUT_LINE.exec(line)?.groups ?? {};
    if (name !== undefined && value !== undefined) {
      outputs.set(name, value);
    }
  }
  return outputs;
}

// Runs the job's shell steps through change detection as the runner does,
// with bash -e, then reads the environment its upgrade test step gets.
async function runJob(workspace: string, baseSha: string): Promise<JobRun> {
  const temp = join(root, "runner-temp");
  ensureScratchDirectory(temp);
  const outputs = new Map<string, Map<string, string>>();
  const log: string[] = [];
  const steps = stepsOf(WORKFLOW, JOB);
  async function runSteps(index: number): Promise<string | undefined> {
    const step = steps.at(index);
    if (step === undefined) {
      return undefined;
    }
    const script = textAt(step, "run");
    if (script !== "") {
      const output = join(temp, `output-${index}`);
      writeFileSync(output, "");
      const { status, stdout, stderr } = await run(
        workspace,
        [
          ...settingsOf(step, baseSha, outputs),
          `GITHUB_OUTPUT=${output}`,
          `RUNNER_TEMP=${temp}`,
        ],
        ["bash", "-e", "-c", script],
        true,
      );
      log.push(stdout, stderr);
      if (status !== 0) {
        return `${textAt(step, "name")}: ${stdout}${stderr}`;
      }
      outputs.set(textAt(step, "id"), outputsOf(output));
    }
    if (textAt(step, "name") === DETECT_STEP) {
      return undefined;
    }
    return await runSteps(index + 1);
  }

  const failure = await runSteps(0);
  if (failure !== undefined) {
    return {
      failure,
      log: log.join(""),
      changed: false,
      changes: "",
      upgradeBase: undefined,
    };
  }
  const upgrade = jobStep("run", UPGRADE_RUN);
  const base = settingsOf(upgrade, baseSha, outputs)
    .find((setting) => setting.startsWith("MIGRATION_BASE="))
    ?.slice("MIGRATION_BASE=".length);
  return {
    log: log.join(""),
    failure: undefined,
    changed: outputs.get("migrations")?.get("changed") === "true",
    changes: readFileSync(join(temp, "migration-changes"), "utf8").trim(),
    upgradeBase: base,
  };
}

// The base migrations the upgrade script hands the upgrade test from
// workspace, as listed by a stand-in for vitest.
async function upgradeScriptMigrations(
  workspace: string,
  base: string,
): Promise<Outcome> {
  const bin = join(root, "bin");
  ensureScratchDirectory(bin);
  writeFileSync(
    join(bin, "vitest"),
    `#!/bin/bash
ls "$MIGRATION_BASE_FOLDER"
`,
    { mode: EXECUTABLE },
  );
  return await run(
    join(workspace, "apps/web"),
    [`MIGRATION_BASE=${base}`, `STUB_BIN=${bin}`],
    [
      "bash",
      "-e",
      "-c",
      'PATH="$STUB_BIN:$PATH" exec bash "$0"',
      UPGRADE_SCRIPT,
    ],
  );
}

describe("CI migration upgrade", () => {
  beforeEach(() => {
    root = scratchDirectory("buddy-migration-upgrade");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  describe("the CI migration-upgrade job", () => {
    test("upgrades from the main commit the PR merges into after main moved", async () => {
      const { origin, opened, mergedInto } = await pullRequest({
        pr: ["apps/web/drizzle/0002_pr.sql"],
        main: ["apps/web/drizzle/0001_main.sql"],
      });
      const workspace = await checkout(origin, PULL_REF);

      const job = await runJob(workspace, opened);

      expect(job.failure).toBeUndefined();
      expect(job.log).toContain("Migration base");
      expect(job.log).toContain(mergedInto);
      expect(job.changed).toBe(true);
      expect(job.changes).toBe("apps/web/drizzle/0002_pr.sql");
      expect(job.upgradeBase).toBe(mergedInto);

      const script = await upgradeScriptMigrations(
        workspace,
        job.upgradeBase ?? "",
      );

      expect(script.status, script.stderr).toBe(0);
      expect(
        script.stdout.split("\n").filter((line) => line !== ""),
      ).toStrictEqual(["0000_start.sql", "0001_main.sql"]);
    });

    test("skips the upgrade test when only main changed migrations", async () => {
      const { origin, opened, mergedInto } = await pullRequest({
        pr: ["README.md"],
        main: ["apps/web/drizzle/0001_main.sql"],
      });

      const job = await runJob(await checkout(origin, PULL_REF), opened);

      expect(job.failure).toBeUndefined();
      expect(job.log).toContain(mergedInto);
      expect(job.changed).toBe(false);
      expect(job.changes).toBe("");
    });

    test("rejects a pull request that rewrites an existing SQL migration", async () => {
      const { origin, opened } = await pullRequest({
        pr: ["apps/web/drizzle/0000_start.sql"],
        main: ["README.md"],
      });

      const job = await runJob(await checkout(origin, PULL_REF), opened);

      expect(job.failure).toContain("Keep existing SQL migrations");
      expect(job.log).toContain("0000_start.sql");
    });

    test("fails, rather than skip the upgrade test, without a PR merge checkout", async () => {
      const { origin, mergedInto } = await pullRequest({
        pr: ["apps/web/drizzle/0002_pr.sql"],
        main: ["README.md"],
      });

      const job = await runJob(
        await checkout(origin, "refs/heads/pr"),
        mergedInto,
      );

      expect(job.failure).toContain("HEAD is not a PR merge commit");
      expect(job.changed).toBe(false);
    });
  });
});
