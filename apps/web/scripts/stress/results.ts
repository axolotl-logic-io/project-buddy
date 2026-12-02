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
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { z } from "zod";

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

function readJson(file: string): unknown {
  if (!existsSync(file)) {
    return undefined;
  }
  return parseJson(readFileSync(file, "utf8"));
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function readSteps(file: string): z.infer<typeof STEP>[] {
  if (!existsSync(file)) {
    return [];
  }
  return readFileSync(file, "utf8")
    .split("\n")
    .flatMap((line) => {
      const parsed = STEP.safeParse(parseJson(line));
      if (!parsed.success) {
        return [];
      }
      return [parsed.data];
    });
}

// Every file below folder, as paths from base.
function filesUnder(folder: string, base: string): string[] {
  if (!existsSync(folder)) {
    return [];
  }
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(base, join(entry.parentPath, entry.name)));
}

function logTail(runDir: string): string {
  const log = join(runDir, "output.log");
  if (!existsSync(log)) {
    return "";
  }
  return readFileSync(log, "utf8")
    .trimEnd()
    .split("\n")
    .slice(-LOG_TAIL_LINES)
    .join("\n");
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
function screenshotsOf(runDir: string, file: string): string[] {
  const name = file.split("/").at(-1) ?? file;
  return filesUnder(join(runDir, "evidence"), runDir).filter((path) =>
    path.includes(`/failure-screenshots/${name}/`),
  );
}

function vitestLines(runDir: string, report: unknown): Measured[] {
  const parsed = VITEST_REPORT.safeParse(report);
  if (!parsed.success) {
    return [];
  }
  const lines: Measured[] = parsed.data.tests
    .filter((test) => test.state === "passed" || test.state === "failed")
    .map((test) => {
      const error = joined(test.errors, "message");
      const status = vitestOutcome(test.state, error);
      let evidence: string[] = [];
      if (status !== "passed") {
        evidence = screenshotsOf(runDir, test.file);
      }
      return {
        test: `${test.file} > ${test.name}`,
        project: test.project,
        status,
        durationMs: Math.round(test.durationMs),
        error,
        stack: joined(test.errors, "stack"),
        evidence,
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
  runDir: string,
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
        stack: logTail(runDir),
        evidence: ["output.log"],
      },
    ],
  };
}

function readRun(runDir: string, info: RunInfo, hostExit?: number): RunResult {
  const steps = readSteps(join(runDir, "steps.jsonl"));
  const exitFile = RUN_EXIT.safeParse(readJson(join(runDir, "exit.json")));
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
      error = `The runner recorded ${oomKills.toString(10)} out-of-memory kills during this run. The count includes all copies.`;
    }
    return runnerFailure(runDir, info, exit, {
      test: `${RUN_FAILURE} out of memory or killed`,
      error,
    });
  }
  const timedOut = hostExit === TIMEOUT_EXIT || recorded?.timedOut === true;
  if (!timedOut && recorded === undefined) {
    return runnerFailure(runDir, info, exit, {
      test: RUN_FAILURE,
      error: "The run left no exit status.",
    });
  }
  const tests = [
    ...vitestLines(runDir, readJson(join(runDir, "vitest.json"))),
    ...playwrightLines(readJson(join(runDir, "playwright.json"))),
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
      error: `${step.step} exited ${step.exit.toString(10)} with no failed test`,
      stack: logTail(runDir),
      evidence: ["output.log"],
    }));
  if (timedOut) {
    lines.push({
      test: RUN_FAILURE,
      project: "",
      status: "timedOut",
      durationMs: recorded?.duration_ms ?? 0,
      error: "The run passed its deadline and was stopped",
      stack: logTail(runDir),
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
