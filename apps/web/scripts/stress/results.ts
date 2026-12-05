// The stress harness's results (scripts/stress.ts): what one lane run did to
// each test, read from the reports container.sh leaves in the run's folder,
// and how often each test failed across a session's runs.
//
// A run's folder holds steps.jsonl (each step's exit status and duration),
// exit.json (the run's), output.log, and vitest.json
// (scripts/stress/vitest-reporter.ts) or playwright.json when the lane runs
// Vitest or Playwright. A step whose failure no test explains, such as a
// crash, an unhandled error or a run past its deadline, is reported as a
// test named after the step, so every failed run has a line.
import { readdir } from "node:fs/promises";
import { join, relative } from "node:path";
import { z } from "zod";
import { readEvidence } from "./evidence-files.ts";

const OUTCOME = z.enum(["passed", "failed", "timedOut"]);
type Outcome = z.infer<typeof OUTCOME>;

// Where and how one run ran, as recorded in each of its lines.
interface RunInfo {
  readonly session: string;
  readonly run: string;
  readonly round: number;
  readonly copy: number;
  readonly lane: string;
  readonly commit: string;
  readonly seed: number | null;
}

// What one run did to one test. Evidence paths are relative to the run's
// folder.
interface Measured {
  readonly test: string;
  readonly project: string;
  readonly status: Outcome;
  readonly durationMs: number;
  readonly error: string | null;
  readonly stack: string | null;
  readonly evidence: readonly string[];
}

const RESULT_LINE = z.object({
  session: z.string(),
  run: z.string(),
  round: z.number(),
  copy: z.number(),
  lane: z.string(),
  commit: z.string(),
  seed: z.number().nullable(),
  test: z.string(),
  project: z.string(),
  status: OUTCOME,
  durationMs: z.number(),
  error: z.string().nullable(),
  stack: z.string().nullable(),
  evidence: z.array(z.string()),
});
type ResultLine = RunInfo & Measured;

interface TestRate {
  readonly test: string;
  readonly project: string;
  readonly runs: number;
  readonly failed: number;
  readonly timedOut: number;
  readonly rate: number;
  readonly firstError: string | null;
  readonly failedRuns: readonly string[];
}

interface RunResult {
  readonly exit: number;
  readonly runnerFailure: boolean;
  readonly resultsComplete: boolean;
  readonly lines: ResultLine[];
}

const KILLED_EXIT = 137;
const TIMEOUT_EXIT = 124;
const LOG_TAIL_LINES = 60;
const TIMED_OUT = /(?:Test|Hook) timed out in \d+ms/u;
const RUN_FAILURE = "(run)";
const TEST_REPORT_STEPS = new Set([
  "test:repository",
  "test:server",
  "test:browser",
  "test:ui-integration",
  "test:acceptance",
  "test:built-site",
  "test:system",
]);
const PLAYWRIGHT_OUTPUT = /^\/work\/copy-\d+\/apps\/web\/playwright-runs\//u;

const STEP = z.object({
  step: z.string(),
  exit: z.number(),
  // biome-ignore lint/style/useNamingConvention: container.sh's JSON field
  duration_ms: z.number(),
});

const RUN_EXIT = z.object({
  exit: z.number(),
  // biome-ignore lint/style/useNamingConvention: container.sh's JSON field
  duration_ms: z.number(),
  timedOut: z.boolean().optional(),
  // biome-ignore lint/style/useNamingConvention: container.sh's JSON field
  oom_kills: z.number().optional(),
});

const ERROR = z.object({
  message: z.string().optional(),
  stack: z.string().nullish(),
});

const VITEST_REPORT = z.object({
  tests: z.array(
    z.object({
      project: z.string(),
      file: z.string(),
      name: z.string(),
      state: z.string(),
      durationMs: z.number(),
      errors: z.array(ERROR),
    }),
  ),
  unhandledErrors: z.array(ERROR),
});

// Playwright's json reporter.
const PLAYWRIGHT_SPEC = z.object({
  title: z.string(),
  file: z.string(),
  tests: z.array(
    z.object({
      projectName: z.string(),
      results: z.array(
        z.object({
          status: z.string(),
          duration: z.number(),
          error: ERROR.optional(),
          attachments: z.array(z.object({ path: z.string().optional() })),
        }),
      ),
    }),
  ),
});
type PlaywrightSpec = z.infer<typeof PLAYWRIGHT_SPEC>;
type PlaywrightResult = PlaywrightSpec["tests"][number]["results"][number];
interface PlaywrightSuite {
  readonly title: string;
  readonly specs?: readonly PlaywrightSpec[] | undefined;
  readonly suites?: readonly PlaywrightSuite[] | undefined;
}
const PLAYWRIGHT_SUITE: z.ZodType<PlaywrightSuite> = z.lazy(() =>
  z.object({
    title: z.string(),
    specs: z.array(PLAYWRIGHT_SPEC).optional(),
    suites: z.array(PLAYWRIGHT_SUITE).optional(),
  }),
);
const PLAYWRIGHT_REPORT = z.object({
  suites: z.array(PLAYWRIGHT_SUITE),
  errors: z.array(ERROR),
});

async function readJson(file: string): Promise<unknown> {
  const text = await readEvidence(file);
  if (text !== undefined) {
    return parseJson(text);
  }
  return undefined;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function readSteps(file: string): Promise<z.infer<typeof STEP>[]> {
  const text = await readEvidence(file);
  return (text ?? "").split("\n").flatMap((line) => {
    const parsed = STEP.safeParse(parseJson(line));
    if (!parsed.success) {
      return [];
    }
    return [parsed.data];
  });
}

// Every file below folder, as paths from base.
async function filesUnder(folder: string, base: string): Promise<string[]> {
  try {
    const entries = await readdir(folder, {
      recursive: true,
      withFileTypes: true,
    });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) => relative(base, join(entry.parentPath, entry.name)));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

async function logTail(runDir: string): Promise<string> {
  const log = await readEvidence(join(runDir, "output.log"));
  return (log ?? "").trimEnd().split("\n").slice(-LOG_TAIL_LINES).join("\n");
}

function joined(
  errors: readonly z.infer<typeof ERROR>[],
  part: "message" | "stack",
): string | null {
  const texts = errors.flatMap((error) => error[part] ?? []);
  if (texts.length === 0) {
    return null;
  }
  return texts.join("\n\n");
}

function vitestOutcome(state: string, error: string | null): Outcome {
  if (state === "passed") {
    return "passed";
  }
  if (error !== null && TIMED_OUT.exec(error) !== null) {
    return "timedOut";
  }
  return "failed";
}

// The failure screenshots Vitest's browser mode took of file's tests, in
// .vitest/attachments/failure-screenshots/FILE/ (container.sh moves .vitest
// to evidence/vitest).
function screenshotsOf(evidence: readonly string[], file: string): string[] {
  const name = file.split("/").at(-1) ?? file;
  return evidence.filter((path) =>
    path.includes(`/failure-screenshots/${name}/`),
  );
}

async function vitestLines(
  runDir: string,
  report: unknown,
): Promise<Measured[]> {
  const parsed = VITEST_REPORT.safeParse(report);
  if (!parsed.success) {
    return [];
  }
  // Snapshot the files once per run, even when several tests failed.
  const evidence = await filesUnder(join(runDir, "evidence"), runDir);
  const lines: Measured[] = parsed.data.tests
    .filter((test) => test.state === "passed" || test.state === "failed")
    .map((test) => {
      const error = joined(test.errors, "message");
      const status = vitestOutcome(test.state, error);
      let screenshots: string[] = [];
      if (status !== "passed") {
        screenshots = screenshotsOf(evidence, test.file);
      }
      return {
        test: `${test.file} > ${test.name}`,
        project: test.project,
        status,
        durationMs: Math.round(test.durationMs),
        error,
        stack: joined(test.errors, "stack"),
        evidence: screenshots,
      };
    });
  if (parsed.data.unhandledErrors.length > 0) {
    lines.push({
      test: `${RUN_FAILURE} unhandled errors`,
      project: "",
      status: "failed",
      durationMs: 0,
      error: joined(parsed.data.unhandledErrors, "message"),
      stack: joined(parsed.data.unhandledErrors, "stack"),
      evidence: ["output.log"],
    });
  }
  return lines;
}

function playwrightSpecs(
  suite: PlaywrightSuite,
  titles: readonly string[],
): { titles: string[]; spec: PlaywrightSpec }[] {
  const here = [...titles];
  // The top suites are files, which each spec names already.
  if (suite.title !== "" && !suite.title.endsWith(".ts")) {
    here.push(suite.title);
  }
  return [
    ...(suite.specs ?? []).map((spec) => ({ titles: here, spec })),
    ...(suite.suites ?? []).flatMap((child) => playwrightSpecs(child, here)),
  ];
}

// Playwright's attachments name paths inside the copy's checkout, which
// container.sh moves to the run's evidence folder.
function playwrightEvidence(path: string | undefined): string[] {
  if (path === undefined || PLAYWRIGHT_OUTPUT.exec(path) === null) {
    return [];
  }
  return [path.replace(PLAYWRIGHT_OUTPUT, "evidence/playwright-runs/")];
}

function playwrightOutcome(status: string): Outcome | undefined {
  if (status === "passed") {
    return "passed";
  }
  if (status === "timedOut") {
    return "timedOut";
  }
  if (status === "failed" || status === "interrupted") {
    return "failed";
  }
  return undefined;
}

// A Playwright test's result, unless it was skipped.
function playwrightLine(
  titles: readonly string[],
  spec: PlaywrightSpec,
  project: string,
  result: PlaywrightResult,
): Measured[] {
  const status = playwrightOutcome(result.status);
  if (status === undefined) {
    return [];
  }
  return [
    {
      test: [`test/${spec.file}`, ...titles, spec.title].join(" > "),
      project,
      status,
      durationMs: Math.round(result.duration),
      error: result.error?.message ?? null,
      stack: result.error?.stack ?? null,
      evidence: result.attachments.flatMap(({ path }) =>
        playwrightEvidence(path),
      ),
    },
  ];
}

function playwrightLines(report: unknown): Measured[] {
  const parsed = PLAYWRIGHT_REPORT.safeParse(report);
  if (!parsed.success) {
    return [];
  }
  const specs = parsed.data.suites.flatMap((suite) =>
    playwrightSpecs(suite, []),
  );
  const lines: Measured[] = specs.flatMap(({ titles, spec }) =>
    spec.tests.flatMap(({ projectName, results }) =>
      results.flatMap((result) =>
        playwrightLine(titles, spec, projectName, result),
      ),
    ),
  );
  if (parsed.data.errors.length > 0) {
    lines.push({
      test: `${RUN_FAILURE} errors outside tests`,
      project: "",
      status: "failed",
      durationMs: 0,
      error: joined(parsed.data.errors, "message"),
      stack: joined(parsed.data.errors, "stack"),
      evidence: ["output.log"],
    });
  }
  return lines;
}

// Incomplete reports stay on disk as evidence and do not enter the test rates.
function runnerFailure(
  stack: string,
  info: RunInfo,
  exit: number,
  failure: { readonly test: string; readonly error: string },
): RunResult {
  return {
    exit: exit || 1,
    runnerFailure: true,
    resultsComplete: false,
    lines: [
      {
        ...info,
        ...failure,
        project: "",
        status: "failed",
        durationMs: 0,
        stack,
        evidence: ["output.log"],
      },
    ],
  };
}

async function readRun(
  runDir: string,
  info: RunInfo,
  hostExit?: number,
): Promise<RunResult> {
  const [steps, exitReport, stack] = await Promise.all([
    readSteps(join(runDir, "steps.jsonl")),
    readJson(join(runDir, "exit.json")),
    logTail(runDir),
  ]);
  const exitFile = RUN_EXIT.safeParse(exitReport);
  const recorded = exitFile.data;
  let exit = hostExit ?? 0;
  if (exit === 0) {
    exit = recorded?.exit ?? 0;
  }
  const oomKills = recorded?.oom_kills ?? 0;
  if (
    exit === KILLED_EXIT ||
    recorded?.exit === KILLED_EXIT ||
    steps.some((step) => step.exit === KILLED_EXIT) ||
    oomKills > 0
  ) {
    let error = "The run or one of its steps exited 137.";
    if (oomKills > 0) {
      error = `The runner recorded ${oomKills} out-of-memory kills during this run. The count includes all copies.`;
    }
    return runnerFailure(stack, info, exit, {
      test: `${RUN_FAILURE} out of memory or killed`,
      error,
    });
  }
  const timedOut = hostExit === TIMEOUT_EXIT || recorded?.timedOut === true;
  if (!timedOut && recorded === undefined) {
    return runnerFailure(stack, info, exit, {
      test: RUN_FAILURE,
      error: "The run left no exit status.",
    });
  }
  const [vitestReport, playwrightReport] = await Promise.all([
    readJson(join(runDir, "vitest.json")),
    readJson(join(runDir, "playwright.json")),
  ]);
  const tests = [
    ...(await vitestLines(runDir, vitestReport)),
    ...playwrightLines(playwrightReport),
  ];
  const testFailed = tests.some((line) => line.status !== "passed");
  const lines: Measured[] = steps
    .filter(
      (step) =>
        step.exit !== 0 && !(testFailed && TEST_REPORT_STEPS.has(step.step)),
    )
    .map((step) => ({
      test: `${RUN_FAILURE} ${step.step}`,
      project: "",
      status: "failed",
      durationMs: step.duration_ms,
      error: `${step.step} exited ${step.exit} with no failed test`,
      stack,
      evidence: ["output.log"],
    }));
  if (timedOut) {
    lines.push({
      test: RUN_FAILURE,
      project: "",
      status: "timedOut",
      durationMs: recorded?.duration_ms ?? 0,
      error: "The run passed its deadline and was stopped",
      stack,
      evidence: ["output.log"],
    });
  }
  return {
    exit,
    runnerFailure: false,
    resultsComplete: !timedOut,
    lines: [...tests, ...lines].map((line) => ({ ...info, ...line })),
  };
}

// Each failing test's failure rate over the runs it ran in, worst first.
function failureRates(lines: readonly ResultLine[]): TestRate[] {
  const byTest = new Map<string, ResultLine[]>();
  for (const line of lines) {
    const key = `${line.test}\0${line.project}`;
    byTest.set(key, [...(byTest.get(key) ?? []), line]);
  }
  return [...byTest.values()]
    .map((runs) => {
      const failures = runs.filter((line) => line.status !== "passed");
      return {
        test: runs[0]?.test ?? "",
        project: runs[0]?.project ?? "",
        runs: runs.length,
        failed: failures.filter((line) => line.status === "failed").length,
        timedOut: failures.filter((line) => line.status === "timedOut").length,
        rate: failures.length / runs.length,
        firstError: failures[0]?.error ?? null,
        failedRuns: failures.map((line) => line.run),
      };
    })
    .filter((rate) => rate.rate > 0)
    .toSorted((a, b) => b.rate - a.rate || a.test.localeCompare(b.test));
}

export type { Outcome, ResultLine, RunInfo, TestRate };
export { failureRates, KILLED_EXIT, RESULT_LINE, readRun, TIMEOUT_EXIT };
