// `mise run //apps/web:stress`: runs one CI lane over and over in a Linux
// container like CI's runners, to find flaky tests the way CI meets them.
//
// The runner container (scripts/stress/Dockerfile) is the Playwright image
// with a runner's tools, on a runner's CPUs. It holds a checkout of the
// commit for each copy of the lane, and its own Docker, which starts the
// commit's test database server as CI does. Running several copies at once
// loads the runner as a busy machine does. scripts/stress/container.sh runs
// the lane in each copy; scripts/stress/results.ts reads what each test did.
//
// Each run's log, reports and evidence go to OUT/SESSION/runs/; every test
// result of every run to OUT/SESSION/results.jsonl; and each failing test's
// rate to summary.json and summary.md. --help lists the options.

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { setInterval } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { z } from "zod";
import { GIT_METADATA_BUDGET } from "../../../scripts/subprocess-budgets.ts";
import { readEvidence } from "./stress/evidence-files.ts";
import {
  BYTES_PER_MIB,
  LANES,
  MIB_PER_GIB,
  runnerMemory,
} from "./stress/memory.ts";
import {
  failureRates,
  KILLED_EXIT,
  RESULT_LINE,
  type ResultLine,
  type RunInfo,
  readRun,
  type TestRate,
  TIMEOUT_EXIT,
} from "./stress/results.ts";
import { createSubprocesses } from "./subprocesses.mts";

// The image CI's browser lanes match: Playwright's, at the site's version.
const BASE_IMAGE = "mcr.microsoft.com/playwright:v1.64.0-noble";
// A GitHub ubuntu-latest runner's CPUs.
const RUNNER_CPUS = 4;
// CI's job deadline.
const RUN_TIMEOUT_MINUTES = 40;
const DOCKER_CONTROL_BUDGET = {
  name: "stress runner control",
  timeout: 60_000,
};
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const KILL_AFTER_SECONDS = 30;
const SHORT_SHA = 8;
const SHORT_HASH = 12;
// Run folders sort by round up to this many digits.
const ROUND_DIGITS = 3;
const PERCENT = 100;
const MAX_SEED = 2_147_483_648;
const ERROR_CELL_LENGTH = 160;
const SCRIPTS = resolve(import.meta.dirname, "stress");
const NPM_CACHE_VOLUME = "pb-stress-npm-cache";
const MISE_VOLUME = "pb-stress-mise";
const DEFAULT_OUT = join(tmpdir(), "project-buddy-stress");
const NOT_NAME_CHARACTERS = /[^\da-z]+/gu;
const PIPE_OR_NEWLINE = /[|\n]/gu;
const CPU_LIST_SEPARATOR = /[,-]/u;
const TIMESTAMP_PUNCTUATION = /[-:]/gu;
const TIMESTAMP_LENGTH: number = "YYYYMMDDTHHMMSS".length;

const HELP: string = `mise run //apps/web:stress -- --lane LANE [options]

Runs LANE (${LANES.join(", ")}) in a container like CI's runners.

  --commit REV           the commit to test (HEAD)
  --repeat N             rounds to run (1)
  --concurrency N        copies of the lane each round runs at once (1)
  --cpu-load-workers N   busy CPU workers per copy during the lane (0)
  --cpus N               the runner's CPUs (${RUNNER_CPUS.toString(10)})
  --cpuset LIST          which of Docker's CPUs, such as 4-7 (0 to N-1)
  --memory SIZE          the runner's memory, such as 6g (Docker's, less 1 GiB)
  --shuffle              shuffle the order of files and tests (Vitest lanes)
  --seed N               the first run's shuffle seed; each run adds its index
  --file PATH            only this test file, from apps/web; repeatable
  --test-name PATTERN    only the tests whose names match
  --browser NAME         only chromium or webkit (browser, system)
  --migration-base REV   the commit migration-upgrade seeds at (REV's parent)
  --run-timeout MINUTES  stop a run after this long (${RUN_TIMEOUT_MINUTES.toString(10)})
  --label TEXT           added to the session's folder name
  --out DIR              where sessions go (${DEFAULT_OUT})
  --base-image IMAGE     the image the runner's is built on (${BASE_IMAGE})
  --no-wait              fail if another stress session is using Docker
  --keep                 keep the runner and its volumes afterwards
`;

const OPTIONS = z
  .object({
    lane: z.enum(LANES),
    commit: z.string().default("HEAD"),
    repeat: z.coerce.number().int().positive().default(1),
    concurrency: z.coerce.number().int().positive().default(1),
    cpuLoadWorkers: z.coerce.number().int().nonnegative().default(0),
    cpus: z.coerce.number().int().positive().default(RUNNER_CPUS),
    cpuset: z.string().optional(),
    memory: z.string().optional(),
    shuffle: z.boolean().default(false),
    seed: z.coerce.number().int().nonnegative().optional(),
    file: z.array(z.string()).default([]),
    testName: z.string().optional(),
    browser: z.enum(["chromium", "webkit"]).optional(),
    migrationBase: z.string().optional(),
    runTimeout: z.coerce.number().positive().default(RUN_TIMEOUT_MINUTES),
    label: z.string().optional(),
    out: z.string().default(DEFAULT_OUT),
    baseImage: z.string().default(BASE_IMAGE),
    noWait: z.boolean().default(false),
    keep: z.boolean().default(false),
  })
  .refine((options) => !(options.shuffle && options.lane === "system"), {
    error: "Playwright can't shuffle its tests: drop --shuffle for system",
  });

type Options = z.infer<typeof OPTIONS>;

interface Machine {
  readonly cpus: number;
  readonly memoryBytes: number;
}

interface Session {
  readonly options: Options;
  readonly id: string;
  readonly folder: string;
  readonly commit: string;
  readonly cpuset: string;
  // The runner's memory, as docker run's --memory takes it.
  readonly memory: string;
  // The runner container's name, which its volumes' names start with.
  readonly runner: string;
  readonly baseSeed: number | null;
  readonly signal: AbortSignal;
  readonly appendResults: (text: string) => Promise<void>;
}

interface RunRecord {
  readonly run: string;
  readonly round: number;
  readonly copy: number;
  readonly seed: number | null;
  readonly exit: number;
  readonly durationMs: number;
  readonly failures: number;
  readonly runnerFailure: boolean;
  readonly resultsComplete: boolean;
}

const gitCommands = createSubprocesses(GIT_METADATA_BUDGET);
const dockerCommands = createSubprocesses(DOCKER_CONTROL_BUDGET);

async function git(...args: string[]): Promise<string> {
  const { stdout, stderr } = await gitCommands.run("git", args);
  process.stderr.write(stderr);
  return stdout.trim();
}

async function docker(...args: string[]): Promise<string> {
  const { stdout, stderr } = await dockerCommands.run("docker", args);
  process.stderr.write(stderr);
  return stdout.trim();
}

function dockerChild(
  signal: AbortSignal,
  args: string[],
  stdio: "ignore" | "inherit",
): Promise<number> {
  const child = spawn("docker", args, { stdio, signal, killSignal: "SIGKILL" });
  return new Promise((done, reject) => {
    child.on("error", reject);
    child.on("close", (code, exitSignal) => {
      if (exitSignal === "SIGKILL") {
        done(KILLED_EXIT);
      } else {
        done(code ?? 1);
      }
    });
  });
}

// Runs docker with its output shown, for the long steps.
async function dockerShown(session: Session, ...args: string[]): Promise<void> {
  const exit = await dockerChild(session.signal, args, "inherit");
  if (exit !== 0) {
    throw new Error(
      `docker ${args[0] ?? "(no command)"} exited ${exit.toString(10)}`,
    );
  }
}

function say(text: string): void {
  process.stdout.write(`${text}\n`);
}

function seconds(ms: number): string {
  return (ms / MS_PER_SECOND).toFixed(0);
}

// What Docker can give the runner, said once.
async function dockerMachine(): Promise<Machine> {
  const [cpus = "0", memoryBytes = "0"] = (
    await docker("info", "--format", "{{.NCPU}} {{.MemTotal}}")
  ).split(" ");
  const machine = { cpus: Number(cpus), memoryBytes: Number(memoryBytes) };
  const gib = machine.memoryBytes / BYTES_PER_MIB / MIB_PER_GIB;
  say(
    `Machine: ${availableParallelism().toString(10)} CPUs; Docker: ${machine.cpus.toString(10)} CPUs, ${gib.toFixed(1)} GiB`,
  );
  return machine;
}

async function newSession(
  options: Options,
  memory: string,
  signal: AbortSignal,
): Promise<Session> {
  const commit = await git(
    "rev-parse",
    "--verify",
    `${options.commit}^{commit}`,
  );
  const stamp = new Date()
    .toISOString()
    .replace(TIMESTAMP_PUNCTUATION, "")
    .slice(0, TIMESTAMP_LENGTH);
  const id = [stamp, options.lane, commit.slice(0, SHORT_SHA), options.label]
    .filter((part) => part !== undefined)
    .join("-");
  let baseSeed: number | null = null;
  if (options.shuffle) {
    baseSeed = options.seed ?? Math.floor(Math.random() * MAX_SEED);
  }
  const folder = resolve(options.out, id);
  const results = join(folder, "results.jsonl");
  let written = Promise.resolve();
  // Several copies can finish at once. A single writer keeps their JSON
  // lines intact and keeps reporting failures visible between rounds.
  function appendResults(text: string): Promise<void> {
    written = written.then(() => appendFile(results, text));
    return written;
  }
  return {
    options,
    id,
    folder,
    commit,
    cpuset: options.cpuset ?? `0-${(options.cpus - 1).toString(10)}`,
    memory,
    runner: `pb-stress-${id.toLowerCase().replace(NOT_NAME_CHARACTERS, "-")}`,
    baseSeed,
    signal,
    appendResults,
  };
}

// Refuses CPUs Docker doesn't have.
function checkCpus(session: Session, machine: Machine): void {
  const highest = Math.max(
    ...session.cpuset.split(CPU_LIST_SEPARATOR).map((cpu) => Number(cpu)),
  );
  if (!(highest < machine.cpus)) {
    throw new Error(
      `--cpuset ${session.cpuset} names a CPU Docker lacks (it has ${machine.cpus.toString(10)})`,
    );
  }
}

function runningStressRunners(): Promise<string> {
  return docker(
    "ps",
    "--filter",
    "name=^/pb-stress-",
    "--format",
    "{{.Names}}",
  );
}

// A previous launcher may have left a runner behind, or may predate the lock.
async function waitForDocker(noWait: boolean): Promise<void> {
  const runners = await runningStressRunners();
  if (runners === "") {
    return;
  }
  const names = runners.split("\n").join(", ");
  if (noWait) {
    throw new Error(
      `Stress runners are already using Docker (--no-wait): ${names}`,
    );
  }
  say(`Waiting for stress runners to stop: ${names}`);
  for await (const _tick of setInterval(MS_PER_SECOND)) {
    if ((await runningStressRunners()) === "") {
      return;
    }
  }
}

async function writeSessionFile(
  session: Session,
  machine: Machine,
): Promise<void> {
  await mkdir(join(session.folder, "runs"), { recursive: true });
  const record = {
    session: session.id,
    ...session.options,
    commit: session.commit,
    cpuset: session.cpuset,
    memory: session.memory,
    baseSeed: session.baseSeed,
    dockerCpus: machine.cpus,
    dockerMemoryBytes: machine.memoryBytes,
  };
  await writeFile(
    join(session.folder, "session.json"),
    `${JSON.stringify(record, null, 2)}\n`,
  );
  await writeFile(join(session.folder, "results.jsonl"), "");
}

// Builds the runner image unless Docker has it, named by what it's built
// from.
async function runnerImage(session: Session): Promise<string> {
  const dockerfile = await readFile(join(SCRIPTS, "Dockerfile"), "utf8");
  const hash = createHash("sha256")
    .update(`${session.options.baseImage}\0${dockerfile}`)
    .digest("hex")
    .slice(0, SHORT_HASH);
  const image = `pb-stress-runner:${hash}`;
  const known = await docker("images", "--quiet", image);
  if (known === "") {
    say(`Building ${image} from ${session.options.baseImage}`);
    await dockerShown(
      session,
      "build",
      "--quiet",
      "--build-arg",
      `BASE=${session.options.baseImage}`,
      "--tag",
      image,
      SCRIPTS,
    );
  }
  return image;
}

// Starts the runner with its Docker, as root, then hands the work volume and
// caches to pwuser, who runs the lanes. Its Docker needs the privileges.
async function startRunner(session: Session): Promise<void> {
  const source = await git(
    "rev-parse",
    "--path-format=absolute",
    "--git-common-dir",
  );
  await docker(
    "run",
    "--detach",
    "--name",
    session.runner,
    "--privileged",
    "--init",
    "--ipc=host",
    "--cpuset-cpus",
    session.cpuset,
    "--memory",
    session.memory,
    "--volume",
    `${source}:/source:ro`,
    "--volume",
    `${SCRIPTS}:/stress:ro`,
    "--volume",
    `${fileURLToPath(new URL("../../../scripts/node-environment.ts", import.meta.url))}:/scripts/node-environment.ts:ro`,
    "--volume",
    `${session.runner}-work:/work`,
    "--volume",
    `${session.runner}-docker:/var/lib/docker`,
    "--volume",
    `${NPM_CACHE_VOLUME}:/home/pwuser/.npm`,
    "--volume",
    `${MISE_VOLUME}:/home/pwuser/.local`,
    "--volume",
    `${session.folder}:/out`,
    "--workdir",
    "/work",
    await runnerImage(session),
    "sleep",
    "infinity",
  );
  await docker(
    "exec",
    session.runner,
    "chown",
    "pwuser:pwuser",
    "/work",
    "/home/pwuser/.npm",
    "/home/pwuser/.local",
  );
  await dockerShown(
    session,
    "exec",
    session.runner,
    "bash",
    "/stress/container.sh",
    "start",
  );
}

// Installs the commit once, as CI does, makes each copy's checkout of it,
// and starts the test database server if the lane needs it.
async function prepare(session: Session): Promise<void> {
  say(`Preparing ${session.commit} (clone, npm ci, browsers, database)`);
  const started = Date.now();
  await dockerShown(
    session,
    "exec",
    "--user",
    "pwuser",
    "--env",
    `STRESS_LANE=${session.options.lane}`,
    session.runner,
    "bash",
    "/stress/container.sh",
    "prepare",
    session.commit,
    String(session.options.concurrency),
  );
  say(`Prepared in ${seconds(Date.now() - started)} s`);
}

async function stopRunner(session: Session): Promise<void> {
  await dockerCommands.run("docker", [
    "rm",
    "--force",
    "--volumes",
    session.runner,
  ]);
  await dockerCommands.run("docker", [
    "volume",
    "rm",
    "--force",
    `${session.runner}-work`,
    `${session.runner}-docker`,
  ]);
}

// The environment container.sh reads for a run, as docker exec arguments.
function runEnvironment(session: Session, seed: number | null): string[] {
  const { options } = session;
  const variables: [string, string | undefined][] = [
    ["STRESS_LANE", options.lane],
    ["STRESS_CPU_LOAD_WORKERS", String(options.cpuLoadWorkers)],
    ["STRESS_SEED", seed?.toString()],
    ["STRESS_FILES", options.file.join(" ") || undefined],
    ["STRESS_TEST_NAME", options.testName],
    ["STRESS_BROWSER", options.browser],
    ["STRESS_MIGRATION_BASE", options.migrationBase],
  ];
  return variables.flatMap(([name, value]) => {
    if (value === undefined) {
      return [];
    }
    return ["--env", `${name}=${value}`];
  });
}

// Runs the lane once in a copy, resolving to its exit status.
function runCopy(
  session: Session,
  copy: number,
  run: string,
  seed: number | null,
): Promise<number> {
  const deadline = session.options.runTimeout * SECONDS_PER_MINUTE;
  return dockerChild(
    session.signal,
    [
      "exec",
      "--user",
      "pwuser",
      ...runEnvironment(session, seed),
      session.runner,
      "timeout",
      `--kill-after=${KILL_AFTER_SECONDS.toString(10)}`,
      String(deadline),
      "bash",
      "/stress/container.sh",
      "run",
      String(copy),
      `/out/runs/${run}`,
    ],
    "ignore",
  );
}

async function recordRun(
  session: Session,
  info: RunInfo,
  exit: number,
  started: number,
): Promise<RunRecord> {
  const runDir = join(session.folder, "runs", info.run);
  const durationMs = Date.now() - started;
  const exitFile = join(runDir, "exit.json");
  if (exit === TIMEOUT_EXIT && (await readEvidence(exitFile)) === undefined) {
    await writeFile(
      exitFile,
      // biome-ignore lint/style/useNamingConvention: container.sh's JSON field
      `${JSON.stringify({ exit, duration_ms: durationMs, timedOut: true })}\n`,
    );
  }
  const result = await readRun(runDir, info, exit);
  const lines = result.lines.map((line) => ({
    ...line,
    evidence: line.evidence.map((path) => join("runs", info.run, path)),
  }));
  await session.appendResults(
    lines.map((line) => `${JSON.stringify(line)}\n`).join(""),
  );
  const failures = lines.filter((line) => line.status !== "passed").length;
  say(
    `  ${info.run}: exit ${result.exit.toString(10)}, ${runStatus(result)}, ${lines.length.toString(10)} results, ${failures.toString(10)} failed, ${seconds(durationMs)} s`,
  );
  return {
    run: info.run,
    round: info.round,
    copy: info.copy,
    seed: info.seed,
    exit: result.exit,
    runnerFailure: result.runnerFailure,
    resultsComplete: result.resultsComplete,
    durationMs,
    failures,
  };
}

async function runOnce(
  session: Session,
  round: number,
  copy: number,
): Promise<RunRecord> {
  const { options, baseSeed } = session;
  const index = (round - 1) * options.concurrency + copy - 1;
  let seed: number | null = null;
  if (baseSeed !== null) {
    seed = baseSeed + index;
  }
  const run = `r${String(round).padStart(ROUND_DIGITS, "0")}-c${copy}`;
  await mkdir(join(session.folder, "runs", run), { recursive: true });
  const started = Date.now();
  const info = {
    session: session.id,
    run,
    round,
    copy,
    lane: options.lane,
    commit: session.commit,
    seed,
  };
  const exit = await runCopy(session, copy, run, seed);
  return await recordRun(session, info, exit, started);
}

// Runs round and the rounds after it, each once every copy of the round
// before has finished.
async function runRounds(session: Session, round = 1): Promise<RunRecord[]> {
  const { options } = session;
  session.signal.throwIfAborted();
  if (round > options.repeat) {
    return [];
  }
  say(`Round ${round.toString(10)} of ${options.repeat.toString(10)}`);
  const copies = Array.from(
    { length: options.concurrency },
    (_, index) => index + 1,
  );
  const records = await Promise.all(
    copies.map((copy) => runOnce(session, round, copy)),
  );
  return [...records, ...(await runRounds(session, round + 1))];
}

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function cell(text: string | null): string {
  return (text ?? "").replace(PIPE_OR_NEWLINE, " ").slice(0, ERROR_CELL_LENGTH);
}

function settingLines(session: Session, runs: readonly RunRecord[]): string[] {
  const { options } = session;
  const durations = runs.map((run) => run.durationMs);
  const filters = [...options.file, options.testName, options.browser].filter(
    (filter) => filter !== undefined,
  );
  let order = "the runner's";
  if (session.baseSeed !== null) {
    order = `shuffled, seeds ${session.baseSeed.toString(10)} and up`;
  }
  return [
    `- Lane: ${options.lane}`,
    `- Commit: ${session.commit}`,
    `- Runner: ${options.baseImage} with a runner's tools; CPUs ${session.cpuset}; ${session.memory} of memory`,
    `- Load: ${options.concurrency.toString(10)} copies at once, ${options.cpuLoadWorkers.toString(10)} busy CPU workers per copy`,
    `- Rounds: ${options.repeat.toString(10)}; runs: ${runs.length.toString(10)}; failed runs: ${(runs.filter((run) => run.exit !== 0).length).toString(10)}`,
    `- Order: ${order}`,
    `- Filters: ${filters.join(", ") || "none"}`,
    `- Run time: median ${seconds(median(durations))} s, longest ${seconds(Math.max(0, ...durations))} s`,
  ];
}

function rateLines(rates: readonly TestRate[]): string[] {
  if (rates.length === 0) {
    return ["None."];
  }
  return [
    "| Test | Project | Failed | Rate | Timed out | First error | Runs |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rates.map((rate) =>
      [
        "",
        cell(rate.test),
        rate.project,
        `${(rate.failed + rate.timedOut).toString(10)} of ${rate.runs.toString(10)}`,
        `${(rate.rate * PERCENT).toFixed(0)}%`,
        rate.timedOut,
        cell(rate.firstError),
        rate.failedRuns.join(" "),
        "",
      ]
        .join(" | ")
        .trim(),
    ),
  ];
}

function runStatus(
  run: Pick<RunRecord, "runnerFailure" | "resultsComplete">,
): "Runner failure (incomplete results)" | "Incomplete results" | "Complete" {
  if (run.runnerFailure) {
    return "Runner failure (incomplete results)";
  }
  if (!run.resultsComplete) {
    return "Incomplete results";
  }
  return "Complete";
}

function summaryMarkdown(
  session: Session,
  runs: readonly RunRecord[],
  rates: readonly TestRate[],
): string {
  return `${[
    `# Stress session ${session.id}`,
    "",
    ...settingLines(session, runs),
    "",
    "## Failing tests",
    "",
    ...rateLines(rates),
    "",
    "## Runs",
    "",
    "| Run | Seed | Exit | Results | Failures | Seconds |",
    "| --- | --- | --- | --- | --- | --- |",
    ...runs.map(
      (run) =>
        `| ${run.run} | ${(run.seed ?? "").toString(10)} | ${run.exit.toString(10)} | ${runStatus(run)} | ${run.failures.toString(10)} | ${seconds(run.durationMs)} |`,
    ),
  ].join("\n")}\n`;
}

async function readResults(session: Session): Promise<ResultLine[]> {
  const text = await readEvidence(join(session.folder, "results.jsonl"));
  return (text ?? "")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => RESULT_LINE.parse(JSON.parse(line)));
}

async function summarise(
  session: Session,
  runs: readonly RunRecord[],
): Promise<void> {
  const rates = failureRates(await readResults(session));
  await writeFile(
    join(session.folder, "summary.json"),
    `${JSON.stringify({ session: session.id, runs, failing: rates }, null, 2)}\n`,
  );
  const markdown = summaryMarkdown(session, runs, rates);
  await writeFile(join(session.folder, "summary.md"), markdown);
  say(`\n${markdown}\nResults: ${session.folder}`);
}

function parseOptions(): Options | undefined {
  const { values } = parseArgs({
    options: {
      lane: { type: "string" },
      commit: { type: "string" },
      repeat: { type: "string" },
      concurrency: { type: "string" },
      "cpu-load-workers": { type: "string" },
      cpus: { type: "string" },
      cpuset: { type: "string" },
      memory: { type: "string" },
      shuffle: { type: "boolean" },
      seed: { type: "string" },
      file: { type: "string", multiple: true },
      "test-name": { type: "string" },
      browser: { type: "string" },
      "migration-base": { type: "string" },
      "run-timeout": { type: "string" },
      label: { type: "string" },
      out: { type: "string" },
      "base-image": { type: "string" },
      "no-wait": { type: "boolean" },
      keep: { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (values.help === true) {
    process.stdout.write(HELP);
    return undefined;
  }
  const parsed = OPTIONS.safeParse({
    ...values,
    cpuLoadWorkers: values["cpu-load-workers"],
    testName: values["test-name"],
    migrationBase: values["migration-base"],
    runTimeout: values["run-timeout"],
    baseImage: values["base-image"],
    noWait: values["no-wait"],
  });
  if (!parsed.success) {
    process.stderr.write(`${z.prettifyError(parsed.error)}\n\n${HELP}`);
    process.exitCode = 1;
    return undefined;
  }
  return parsed.data;
}

async function main(): Promise<void> {
  const options = parseOptions();
  if (options === undefined) {
    return;
  }
  const machine = await dockerMachine();
  const memory = runnerMemory(machine.memoryBytes, options);
  await waitForDocker(options.noWait);
  const lifetime = new AbortController();
  const session = await newSession(options, memory, lifetime.signal);
  checkCpus(session, machine);
  await writeSessionFile(session, machine);
  say(`Session ${session.id}`);
  function stop(): void {
    lifetime.abort(new Error("Stress run interrupted"));
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    await startRunner(session);
    await prepare(session);
    const runs = await runRounds(session);
    await summarise(session, runs);
    if (runs.some((run) => run.exit !== 0)) {
      process.exitCode = 1;
    }
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
    if (!options.keep) {
      await stopRunner(session);
    }
  }
}

try {
  await main();
} catch (error) {
  process.stderr.write(`stress: ${String(error)}\n`);
  process.exitCode = 1;
}
