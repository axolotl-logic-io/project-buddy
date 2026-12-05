// How long a Playwright run took: a TIME line with how long the web servers
// took to be ready, the build among them (start-system-server.sh prints its
// own), and how long the tests then ran. scripts/test.sh prints TIME lines
// under the stage's result. With `slowest`, it also lists the slowest tests
// and spec files. playwright.config.ts asks for none; on the command line,
// `--reporter=list,./scripts/test-env/playwright-durations.ts` lists 15.
import { relative } from "node:path";
import process from "node:process";
import type {
  FullConfig,
  Reporter,
  TestCase,
  TestResult,
} from "@playwright/test/reporter";

const DEFAULT_SLOWEST = 15;
const MILLISECONDS_PER_SECOND = 1000;
// The width of a listed time, such as " 12.3s", so the names line up.
const TIME_WIDTH = 7;

interface Options {
  // How many of the slowest tests and spec files to list.
  readonly slowest?: number;
}

interface Timing {
  readonly name: string;
  readonly milliseconds: number;
}

function seconds(milliseconds: number): string {
  return `${(milliseconds / MILLISECONDS_PER_SECOND).toFixed(1)}s`;
}

function slowestFirst(timings: Iterable<Timing>, count: number): Timing[] {
  return [...timings]
    .sort((a, b) => b.milliseconds - a.milliseconds)
    .slice(0, count);
}

function printTimings(heading: string, timings: readonly Timing[]): void {
  process.stdout.write(`${heading}\n`);
  for (const timing of timings) {
    process.stdout.write(
      `${seconds(timing.milliseconds).padStart(TIME_WIDTH)}  ${timing.name}\n`,
    );
  }
}

class PlaywrightDurations implements Reporter {
  private readonly slowest: number;
  private configuredAt = performance.now();
  private beganAt = performance.now();
  private readonly tests: Timing[] = [];
  private readonly files = new Map<string, number>();
  private readonly suiteCounts = new Map<string, number>();

  constructor(options: Options = {}) {
    this.slowest = options.slowest ?? DEFAULT_SLOWEST;
  }

  onConfigure(_config: FullConfig): void {
    this.configuredAt = performance.now();
  }

  // Playwright reports the start once its web servers are ready.
  onBegin(): void {
    this.beganAt = performance.now();
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const file = relative(process.cwd(), test.location.file);
    const [, suite] = file.split("/");
    if (suite === "system" || suite === "acceptance") {
      this.suiteCounts.set(suite, (this.suiteCounts.get(suite) ?? 0) + 1);
    }
    const project = test.parent.project()?.name ?? "";
    this.tests.push({
      name: `${project} ${file}:${test.location.line} ${test.title}`,
      milliseconds: result.duration,
    });
    this.files.set(file, (this.files.get(file) ?? 0) + result.duration);
  }

  onEnd(): void {
    const ended = performance.now();
    process.stdout.write(
      `TIME: web servers ready in ${seconds(this.beganAt - this.configuredAt)}; ` +
        `${this.tests.length} tests ran in ${seconds(ended - this.beganAt)}\n`,
    );
    for (const [suite, count] of this.suiteCounts) {
      process.stdout.write(`TIME: ${suite} ran ${count} tests\n`);
    }
    if (this.slowest > 0) {
      printTimings("Slowest tests", slowestFirst(this.tests, this.slowest));
      const files = [...this.files].map(([name, milliseconds]) => ({
        name,
        milliseconds,
      }));
      printTimings(
        "Slowest spec files, all their tests' time",
        slowestFirst(files, this.slowest),
      );
    }
  }
}

export default PlaywrightDurations;
