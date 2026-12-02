import { cp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { suiteEnvironment } from "../../../scripts/test-env/suite-environment.ts";
import { scratchDirectory } from "../../support/scratch-directory.mts";
import {
  type SubprocessBudget,
  type SubprocessResult,
  subprocesses,
} from "../../support/subprocess-test-kit.mts";

const NEXT_ADDRESS =
  /http:\/\/(?<hostname>localhost|127\.0\.0\.1):(?<port>\d+)/u;
// What Next reads to start: the route tree, the config with the modules it
// imports and loads, and the public files. A link in src would be copied as
// a link, as the checkout has it.
const SITE_FILES = [
  "src",
  "public",
  "next.config.ts",
  "tsconfig.json",
  "scripts/dependencies",
];
const next = fileURLToPath(import.meta.resolve("next/dist/bin/next"));
const web = fileURLToPath(new URL("../../../", import.meta.url));

interface DevelopmentServerOptions {
  readonly hostname: string;
  readonly signal: AbortSignal;
  readonly budget: SubprocessBudget;
  readonly logValidation?: boolean;
}

type WaitForLogLine = (matches: (line: string) => boolean) => Promise<void>;

async function withDevelopmentServer(
  { hostname, signal, budget, logValidation }: DevelopmentServerOptions,
  exercise: (origin: string, waitForLogLine: WaitForLogLine) => Promise<void>,
): Promise<SubprocessResult> {
  const project = scratchDirectory("next-dev", { inCheckout: true });
  try {
    await Promise.all([
      ...SITE_FILES.map((file) =>
        cp(join(web, file), join(project, file), {
          recursive: true,
          verbatimSymlinks: true,
        }),
      ),
      writeFile(join(project, "package.json"), '{"private":true}\n'),
    ]);
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      ...suiteEnvironment("server"),
      NODE_ENV: "development",
      NEXT_TELEMETRY_DISABLED: "1",
    };
    if (logValidation === true) {
      Object.assign(env, {
        __NEXT_TEST_MODE: "1",
        NEXT_TEST_LOG_VALIDATION: "1",
      });
    }
    const site = subprocesses(budget).start(
      process.execPath,
      // Next can bind localhost to ::1 while the caller tries 127.0.0.1.
      // Keep the localhost URL and let Next resolve its bind address to IPv4.
      [
        "--dns-result-order=ipv4first",
        next,
        "dev",
        "--hostname",
        hostname,
        "--port",
        "0",
      ],
      {
        cwd: project,
        env,
        signal,
      },
    );
    const output = createInterface({ input: site.stdout });
    function waitForLogLine(matches: (line: string) => boolean): Promise<void> {
      return new Promise((resolve) => {
        function observe(line: string): void {
          if (matches(line)) {
            output.off("line", observe);
            resolve();
          }
        }
        output.on("line", observe);
      });
    }
    const listening = Promise.withResolvers<string>();
    output.on("line", (line): void => {
      const { hostname: reportedHostname, port } =
        NEXT_ADDRESS.exec(line)?.groups ?? {};
      if (reportedHostname === hostname && port !== undefined) {
        listening.resolve(`http://${hostname}:${port}`);
      }
    });
    try {
      const origin = await site.whileRunning(
        listening.promise,
        "Next.js to listen",
      );
      await site.whileRunning(
        exercise(origin, waitForLogLine),
        "Next.js requests",
      );
    } finally {
      output.close();
      await site.close();
    }
    return await site.finished;
  } finally {
    await rm(project, { recursive: true, force: true });
  }
}

export { withDevelopmentServer };
