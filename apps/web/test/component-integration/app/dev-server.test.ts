// `next dev` on the site's routes answers its first request, with no file
// changed after it starts. It runs on a copy of the site, so it never meets
// the checkout's own development server or its lock.
import { cp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { suiteEnvironment } from "../../../scripts/test-env/suite-environment.ts";
import { HTTP_STATUS } from "../../../src/http-status.ts";
import { scratchDirectory } from "../../support/scratch-directory.mts";
import {
  type SubprocessBudget,
  subprocesses,
} from "../../support/subprocess-test-kit.mts";

// Copy the fixture, start Next.js and serve the first request to each page.
const TEST_TIMEOUT_MS = 90_000;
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
// A public file: the server answers it without compiling a page or reaching
// the database.
const PUBLIC_FILE = "/icons/favicon.svg";
const DARK_DOCUMENT = /<html\b[^>]*\bdata-mode="dark"/u;
const next = fileURLToPath(import.meta.resolve("next/dist/bin/next"));
const web = fileURLToPath(new URL("../../../", import.meta.url));

async function withDevelopmentServer(
  hostname: string,
  signal: AbortSignal,
  budget: SubprocessBudget,
  exercise: (origin: string) => Promise<void>,
): Promise<void> {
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
        env: {
          ...process.env,
          ...suiteEnvironment("server"),
          NODE_ENV: "development",
          NEXT_TELEMETRY_DISABLED: "1",
        },
        signal,
      },
    );
    const output = createInterface({ input: site.stdout });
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
      await site.whileRunning(exercise(origin), "Next.js requests");
    } finally {
      output.close();
      await site.close();
    }
  } finally {
    await rm(project, { recursive: true, force: true });
  }
}

describe("dev server", () => {
  test.for(["localhost", "127.0.0.1"])(
    "the development server on %s serves public files and complete pages without a file change",
    { timeout: TEST_TIMEOUT_MS },
    async (hostname, { signal, task }) => {
      await withDevelopmentServer(
        hostname,
        signal,
        task,
        async (origin): Promise<void> => {
          const response = await fetch(`${origin}${PUBLIC_FILE}`, {
            signal,
          });

          expect(response.ok).toBe(true);

          const direct = await fetch(`${origin}/document/login`, {
            headers: { cookie: "pb-complete-page=true" },
            redirect: "manual",
            signal,
          });

          expect(direct.status).toBe(HTTP_STATUS.notFound);

          const login = await fetch(`${origin}/login`, {
            headers: { cookie: "pb-complete-page=true; theme=parchment.dark" },
            redirect: "manual",
            signal,
          });

          expect(login.status).toBe(HTTP_STATUS.ok);

          const html = await login.text();

          expect(html).toMatch(DARK_DOCUMENT);
          expect(html).toContain(">Email me a link</button>");
        },
      );
    },
  );
});
