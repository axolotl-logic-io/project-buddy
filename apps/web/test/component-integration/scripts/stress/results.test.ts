// The stress harness reads what each test did in a lane run from the run's
// folder, and how often each failed across runs (scripts/stress/results.ts).
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import {
  failureRates,
  type RunInfo,
  runResults,
} from "../../../../scripts/stress/results.ts";
import {
  ensureScratchDirectory,
  scratchDirectory,
} from "../../../support/scratch-directory.mts";

const BROWSER_FILE =
  "test/component-integration/components/theme.browser.test.tsx";
const SYSTEM_FILE = "system/sign-in.spec.ts";
const STACK =
  "AssertionError: expected 1 to be 2\n    at theme.browser.test.tsx:9:3";

const folders: string[] = [];

afterEach(async () => {
  await Promise.all(
    folders.splice(0).map((folder) => rm(folder, { recursive: true })),
  );
});

function info(run: string): RunInfo {
  return {
    session: "session",
    run,
    round: 1,
    copy: 1,
    lane: "browser",
    commit: "abc",
    seed: null,
  };
}

interface RunFiles {
  readonly steps: readonly string[];
  readonly exit: string;
  readonly vitest?: object;
  readonly playwright?: object;
  readonly screenshots?: readonly string[];
}

// A run's folder as container.sh leaves it.
async function runFolder(files: RunFiles): Promise<string> {
  const folder = scratchDirectory("pb-stress-run");
  folders.push(folder);
  await writeFile(join(folder, "steps.jsonl"), [...files.steps, ""].join("\n"));
  await writeFile(join(folder, "exit.json"), files.exit);
  await writeFile(join(folder, "output.log"), "the lane's output\n");
  if (files.vitest !== undefined) {
    await writeFile(join(folder, "vitest.json"), JSON.stringify(files.vitest));
  }
  if (files.playwright !== undefined) {
    await writeFile(
      join(folder, "playwright.json"),
      JSON.stringify(files.playwright),
    );
  }
  await Promise.all(
    (files.screenshots ?? []).map(async (screenshot) => {
      ensureScratchDirectory(join(folder, screenshot, ".."));
      await writeFile(join(folder, screenshot), "");
    }),
  );
  return folder;
}

interface VitestTest {
  readonly project: string;
  readonly file: string;
  readonly name: string;
  readonly state: string;
  readonly durationMs: number;
  readonly errors: readonly object[];
}

function vitestTest(
  name: string,
  state: string,
  errors: readonly object[] = [],
): VitestTest {
  return {
    project: "browser (webkit)",
    file: BROWSER_FILE,
    name,
    state,
    durationMs: 120.4,
    errors,
  };
}

test("a Vitest run gives each test's project, outcome, error and screenshots", async () => {
  const screenshot =
    "evidence/vitest/attachments/failure-screenshots/theme.browser.test.tsx/fails.png";
  const folder = await runFolder({
    steps: ['{"step":"test:browser","exit":1,"duration_ms":9000}'],
    exit: '{"exit":1,"duration_ms":9100,"oom_kills":0}',
    vitest: {
      tests: [
        vitestTest("passes", "passed"),
        vitestTest("fails", "failed", [
          { message: "expected 1 to be 2", stack: STACK },
        ]),
        vitestTest("waits", "failed", [
          { message: "Test timed out in 15000ms." },
        ]),
        vitestTest("skipped", "skipped"),
      ],
      unhandledErrors: [],
    },
    screenshots: [screenshot],
  });

  expect(runResults(folder, info("r001-c1"))).toStrictEqual([
    expect.objectContaining({
      test: `${BROWSER_FILE} > passes`,
      project: "browser (webkit)",
      status: "passed",
      durationMs: 120,
      error: null,
      evidence: [],
    }),
    expect.objectContaining({
      test: `${BROWSER_FILE} > fails`,
      status: "failed",
      error: "expected 1 to be 2",
      stack: STACK,
      evidence: [screenshot],
    }),
    expect.objectContaining({
      test: `${BROWSER_FILE} > waits`,
      status: "timedOut",
    }),
  ]);
});

test("a repository test failure leaves independent fast step failures visible", async () => {
  const folder = await runFolder({
    steps: [
      '{"step":"test:scripts","exit":1,"duration_ms":800}',
      '{"step":"test:repository","exit":1,"duration_ms":9000}',
    ],
    exit: '{"exit":1,"duration_ms":9800}',
    vitest: {
      tests: [
        vitestTest("fails", "failed", [{ message: "An assertion failed" }]),
      ],
      unhandledErrors: [],
    },
  });

  expect(
    runResults(folder, { ...info("r001-c1"), lane: "fast" }),
  ).toStrictEqual([
    expect.objectContaining({
      test: `${BROWSER_FILE} > fails`,
      status: "failed",
    }),
    expect.objectContaining({ test: "(run) test:scripts", status: "failed" }),
  ]);
});

test("a step that fails with no failed test, killed for want of memory, is reported as the run's failure", async () => {
  const folder = await runFolder({
    steps: ['{"step":"test:browser","exit":137,"duration_ms":9000}'],
    exit: '{"exit":137,"duration_ms":9100,"oom_kills":1}',
  });

  expect(
    runResults(folder, info("r001-c2")).map((line) => ({
      test: line.test,
      status: line.status,
      run: line.run,
    })),
  ).toStrictEqual([
    { test: "(run) test:browser", status: "failed", run: "r001-c2" },
    { test: "(run) out of memory", status: "failed", run: "r001-c2" },
  ]);
});

test("a failed test records overlapping out-of-memory kills even when the lane exits with code 1", async () => {
  const folder = await runFolder({
    steps: ['{"step":"test:browser","exit":1,"duration_ms":9000}'],
    exit: '{"exit":1,"duration_ms":9100,"oom_kills":1}',
    vitest: {
      tests: [vitestTest("fails", "failed")],
      unhandledErrors: [],
    },
  });

  expect(runResults(folder, info("r002-c1"))).toStrictEqual([
    expect.objectContaining({
      test: `${BROWSER_FILE} > fails`,
      status: "failed",
    }),
    expect.objectContaining({
      test: "(run) out of memory",
      status: "failed",
      evidence: ["output.log"],
    }),
  ]);
});

test("a run stopped at its deadline is reported as timed out", async () => {
  const folder = await runFolder({
    steps: [],
    exit: '{"exit":124,"duration_ms":2400000,"timedOut":true}',
  });

  expect(runResults(folder, info("r002-c1"))).toStrictEqual([
    expect.objectContaining({ test: "(run)", status: "timedOut" }),
  ]);
});

test("a Playwright run names each test by its file and describe blocks, with its trace", async () => {
  const trace =
    "/work/copy-3/apps/web/playwright-runs/12-ab/results/sign-in/trace.zip";
  const folder = await runFolder({
    steps: ['{"step":"test:system","exit":1,"duration_ms":90000}'],
    exit: '{"exit":1,"duration_ms":91000}',
    playwright: {
      suites: [
        {
          title: SYSTEM_FILE,
          suites: [
            {
              title: "sign-in",
              specs: [
                {
                  title: "sends a link",
                  file: SYSTEM_FILE,
                  tests: [
                    {
                      projectName: "webkit",
                      results: [
                        {
                          status: "timedOut",
                          duration: 30_000.6,
                          error: { message: "Test timeout of 30000ms" },
                          attachments: [{ path: trace }, {}],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
      errors: [],
    },
  });

  expect(runResults(folder, info("r001-c3"))).toStrictEqual([
    expect.objectContaining({
      test: `test/${SYSTEM_FILE} > sign-in > sends a link`,
      project: "webkit",
      status: "timedOut",
      durationMs: 30_001,
      evidence: ["evidence/playwright-runs/12-ab/results/sign-in/trace.zip"],
    }),
  ]);
});

test("each failing test's rate counts the runs it ran in, worst first", async () => {
  const runs = await Promise.all(
    [
      ["passed", "failed"],
      ["failed", "passed"],
      ["failed", "passed"],
      ["passed", "passed"],
    ].map(([sometimes, once]) =>
      runFolder({
        steps: ['{"step":"test:browser","exit":0,"duration_ms":1}'],
        exit: '{"exit":0,"duration_ms":1}',
        vitest: {
          tests: [
            vitestTest("sometimes", sometimes ?? "passed"),
            vitestTest("once", once ?? "passed"),
            vitestTest("always passes", "passed"),
          ],
          unhandledErrors: [],
        },
      }),
    ),
  );
  const lines = runs.flatMap((folder, index) =>
    runResults(folder, info(`r00${index + 1}-c1`)),
  );

  expect(
    failureRates(lines).map((rate) => ({
      test: rate.test,
      count: rate.runs,
      rate: rate.rate,
      failedRuns: rate.failedRuns,
    })),
  ).toStrictEqual([
    {
      test: `${BROWSER_FILE} > sometimes`,
      count: 4,
      rate: 0.5,
      failedRuns: ["r002-c1", "r003-c1"],
    },
    {
      test: `${BROWSER_FILE} > once`,
      count: 4,
      rate: 0.25,
      failedRuns: ["r001-c1"],
    },
  ]);
});
