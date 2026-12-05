// The stress harness reads what each test did in a lane run from the run's
// folder, and how often each failed across runs (scripts/stress/results.ts).

import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import {
  failureRates,
  type RunInfo,
  readRun,
} from "../../../../scripts/stress/results.ts";
import { matching } from "../../../support/matchers.mts";
import {
  ensureScratchDirectory,
  scratchDirectory,
} from "../../../support/scratch-directory.mts";

import { subprocesses } from "../../../support/subprocess-test-kit.mts";

const BROWSER_FILE =
  "test/component-integration/components/theme.browser.test.tsx";
const SYSTEM_FILE = "system/sign-in.spec.ts";
const STACK =
  "AssertionError: expected 1 to be 2\n    at theme.browser.test.tsx:9:3";

const folders: string[] = [];

function info(run: string): RunInfo {
  return {
    session: "session",
    run,
    round: 1,
    copy: 1,
    lane: "ui-integration",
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

const INFO_CALL = /^info /u;
const FIRST_CLEANUP = /^rm .*first$/u;
const SECOND_START = /^run .*?-second /u;

describe("stress run results", () => {
  afterEach(async () => {
    await Promise.all(
      folders.splice(0).map((folder) => rm(folder, { recursive: true })),
    );
  });

  test("a Vitest run gives each test's project, outcome, error and screenshots", async () => {
    const screenshot =
      "evidence/vitest/attachments/failure-screenshots/theme.browser.test.tsx/fails.png";
    const folder = await runFolder({
      steps: ['{"step":"test:ui-integration","exit":1,"duration_ms":9000}'],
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

    expect((await readRun(folder, info("r001-c1"))).lines).toStrictEqual([
      matching.objectContaining({
        test: `${BROWSER_FILE} > passes`,
        project: "browser (webkit)",
        status: "passed",
        durationMs: 120,
        error: null,
        evidence: [],
      }),
      matching.objectContaining({
        test: `${BROWSER_FILE} > fails`,
        status: "failed",
        error: "expected 1 to be 2",
        stack: STACK,
        evidence: [screenshot],
      }),
      matching.objectContaining({
        test: `${BROWSER_FILE} > waits`,
        status: "timedOut",
      }),
    ]);
  });

  test("a failed repository test leaves script failures visible", async () => {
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
      (await readRun(folder, { ...info("r001-c1"), lane: "repository" })).lines,
    ).toStrictEqual([
      matching.objectContaining({
        test: `${BROWSER_FILE} > fails`,
        status: "failed",
      }),
      matching.objectContaining({
        test: "(run) test:scripts",
        status: "failed",
      }),
    ]);
  });

  test("an out-of-memory kill invalidates overlapping results even when the copy exits zero", async () => {
    const folder = await runFolder({
      steps: ['{"step":"test:ui-integration","exit":0,"duration_ms":9000}'],
      exit: '{"exit":0,"duration_ms":9100,"oom_kills":1}',
      vitest: {
        tests: [vitestTest("passes before the kill", "passed")],
        unhandledErrors: [],
      },
    });

    await expect(readRun(folder, info("r001-c2"), 0)).resolves.toStrictEqual({
      exit: 1,
      runnerFailure: true,
      resultsComplete: false,
      lines: [
        matching.objectContaining({
          test: "(run) out of memory or killed",
          status: "failed",
          evidence: ["output.log"],
        }),
      ],
    });
  });

  test("a killed step invalidates the run even when the wrapper reports exit 1", async () => {
    const folder = await runFolder({
      steps: ['{"step":"test:ui-integration","exit":137,"duration_ms":9000}'],
      exit: '{"exit":1,"duration_ms":9100}',
      vitest: {
        tests: [vitestTest("fails", "failed")],
        unhandledErrors: [],
      },
    });

    await expect(readRun(folder, info("r001-c1"), 1)).resolves.toMatchObject({
      exit: 1,
      runnerFailure: true,
      resultsComplete: false,
      lines: [{ test: "(run) out of memory or killed", status: "failed" }],
    });
  });

  test("a run stopped at its deadline is reported as timed out", async () => {
    const folder = await runFolder({
      steps: [],
      exit: '{"exit":124,"duration_ms":2400000,"timedOut":true}',
    });

    expect((await readRun(folder, info("r002-c1"))).lines).toStrictEqual([
      matching.objectContaining({ test: "(run)", status: "timedOut" }),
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

    expect((await readRun(folder, info("r001-c3"))).lines).toStrictEqual([
      matching.objectContaining({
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
          steps: ['{"step":"test:ui-integration","exit":0,"duration_ms":1}'],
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
    const outcomes = await Promise.all(
      runs.map((folder, index) => readRun(folder, info(`r00${index + 1}-c1`))),
    );
    const lines = outcomes.flatMap(({ lines: reported }) => reported);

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

  describe("stress launcher", () => {
    const TestBudget = { name: "stress launcher", timeout: 15_000 };
    const Executable = 0o755;
    const Launch = [
      "-c",
      `export STRESS_FIXTURE="$1" PB_STRESS_LOCK_DIR="$1" PATH="$1:$PATH" STRESS_CASE="$2"
shift 2
exec perl scripts/stress/lock.pl scripts/stress.ts "$@" 2>&1`,
      "stress",
    ];
    const Docker: string = `#!/bin/bash
set -eu
printf '%s\\n' "$*" >> "$STRESS_FIXTURE/calls"
case "$1" in
  info) printf '10 8217448448\\n' ;;
  images) printf 'cached-image\\n' ;;
  run)
    while [[ "$1" != --workdir ]]; do
      if [[ "$1" == *:/out ]]; then
        printf '%s\\n' "\${1%:/out}" > "$STRESS_FIXTURE/session"
      fi
      shift
    done
    ;;
  exec)
    case "$*" in
      *'container.sh prepare'*)
        if [[ "\${STRESS_CASE:-}" == hold ]]; then
          printf 'Holding runner preparation\\n'
          read -r
        fi
        ;;
      *'container.sh run'*)
        dir="$(cat "$STRESS_FIXTURE/session")/runs/r001-c1"
        printf '%s\\n' '{"tests":[{"project":"browser","file":"test.ts","name":"reported first","state":"passed","durationMs":5,"errors":[]}],"unhandledErrors":[]}' > "$dir/vitest.json"
        case "\${STRESS_CASE:-}" in
          killed) exit 137 ;;
          oom) printf '%s\\n' '{"exit":0,"duration_ms":12,"oom_kills":1}' > "$dir/exit.json" ;;
          *) printf '%s\\n' '{"exit":0,"duration_ms":12,"oom_kills":0}' > "$dir/exit.json" ;;
        esac
        ;;
    esac
    ;;
esac
`;

    let folder: string;

    beforeEach((): void => {
      folder = scratchDirectory("stress-guards");
      writeFileSync(join(folder, "docker"), Docker, { mode: Executable });
    });

    afterEach((): void => {
      rmSync(folder, { recursive: true, force: true });
    });

    function args(label: string, mode: string, ...flags: string[]): string[] {
      return [
        ...Launch,
        folder,
        mode,
        "--lane",
        "ui-integration",
        "--browser",
        "webkit",
        "--label",
        label,
        "--out",
        folder,
        ...flags,
      ];
    }

    function calls(): string[] {
      return readFileSync(join(folder, "calls"), "utf8").trim().split("\n");
    }

    async function waitForLine(
      stream: Readable,
      message: string,
    ): Promise<void> {
      let output = "";
      for await (const chunk of stream.iterator({ destroyOnReturn: false })) {
        output += String(chunk);
        if (output.includes(message)) {
          return;
        }
      }
      throw new Error(`Process output ended before "${message}"`);
    }

    test.each([
      { flags: ["--concurrency", "2"], maximum: 1 },
      { flags: ["--memory", "6g"], maximum: 0 },
    ])(
      "refuses WebKit over the runner's memory limit and reports a maximum of $maximum",
      {
        timeout: TestBudget.timeout,
      },
      async ({ flags, maximum }): Promise<void> => {
        const result = await subprocesses().run(
          "sh",
          args("refused", "normal", ...flags),
          { allowFailure: true },
        );

        expect(result.status).toBe(1);
        expect(result.stdout).toContain(
          `Largest safe concurrency: ${maximum}.`,
        );
        expect(calls()).toStrictEqual([expect.stringMatching(INFO_CALL)]);
      },
    );

    test.each([
      { outcome: "killed", exit: 137 },
      { outcome: "oom", exit: 1 },
    ])(
      "reports incomplete results and fails the session for $outcome",
      {
        timeout: TestBudget.timeout,
      },
      async ({ outcome, exit }): Promise<void> => {
        const result = await subprocesses().run("sh", args(outcome, outcome), {
          allowFailure: true,
        });

        expect(result.status).toBe(1);

        const session = readFileSync(join(folder, "session"), "utf8").trim();
        const summary: unknown = JSON.parse(
          readFileSync(join(session, "summary.json"), "utf8"),
        );

        expect(summary).toMatchObject({
          runs: [
            {
              exit,
              runnerFailure: true,
              resultsComplete: false,
            },
          ],
          failing: [{ test: "(run) out of memory or killed", failed: 1 }],
        });
        expect(
          readFileSync(join(session, "results.jsonl"), "utf8"),
        ).not.toContain("reported first");
        expect(readFileSync(join(session, "summary.md"), "utf8")).toContain(
          "Runner failure (incomplete results)",
        );
      },
    );

    test.each([
      { signal: "SIGINT", removesRunner: true },
      { signal: "SIGKILL", removesRunner: false },
    ] satisfies { signal: NodeJS.Signals; removesRunner: boolean }[])(
      "waits for the active session and acquires its lock after $signal",
      { timeout: TestBudget.timeout },
      async ({ signal, removesRunner }): Promise<void> => {
        const first = subprocesses().start("sh", args("first", "hold"));
        try {
          await first.whileRunning(
            waitForLine(first.stdout, "Holding runner preparation"),
            "runner preparation",
          );
          const firstCalls = calls();
          const refused = await subprocesses().run(
            "sh",
            args("refused", "normal", "--no-wait"),
            { allowFailure: true },
          );

          expect(refused).toMatchObject({
            status: 1,
            stdout: matching.stringContaining(
              "Another stress session holds the Docker lock",
            ),
          });

          const second = subprocesses().start("sh", args("second", "normal"));
          try {
            await second.whileRunning(
              waitForLine(
                second.stdout,
                "Waiting for the current stress session",
              ),
              "the lock wait",
            );

            expect(calls()).toStrictEqual(firstCalls);

            first.stop(signal);
            await first.finished;

            await expect(second.finished).resolves.toMatchObject({
              status: 0,
              stdout: matching.stringContaining("Complete"),
            });

            const allCalls = calls();
            const secondStart = allCalls.findIndex((call) =>
              SECOND_START.test(call),
            );

            expect(secondStart).toBeGreaterThanOrEqual(firstCalls.length);
            expect(
              allCalls
                .slice(0, secondStart)
                .some((call) => FIRST_CLEANUP.test(call)),
            ).toBe(removesRunner);
          } finally {
            await second.close();
          }
        } finally {
          await first.close();
        }
      },
    );
  });
});
