// Prints the output that belongs to no test, such as the web servers'
// stderr: why start-system-server.sh failed, its RERUN line and the build's
// TIME line. Playwright gives every reporter that output without a test.
// The list reporter prints it, but the github reporter keeps output only on
// a test's result and the html reporter keeps none. So CI's runs
// (playwright.config.ts) add this reporter, and local runs don't need it.
import process from "node:process";
import type { Reporter, TestCase } from "@playwright/test/reporter";

function printOutsideTests(stream: NodeJS.WriteStream) {
  return (chunk: string | Buffer, test: TestCase | undefined): void => {
    if (test === undefined) {
      stream.write(chunk);
    }
  };
}

class PlaywrightServerOutput implements Reporter {
  readonly onStdOut = printOutsideTests(process.stdout);
  readonly onStdErr = printOutsideTests(process.stderr);
}

export default PlaywrightServerOutput;
