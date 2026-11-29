// `next dev` on the site's routes answers its first request, with no file
// changed after it starts. It runs on a copy of the site, so it never meets
// the checkout's own development server or its lock.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { suiteEnvironment } from "../../../scripts/test-env/suite-environment.ts";
import { HTTP_STATUS } from "../../../src/http-status.ts";

const START_TIMEOUT_MS = 20_000;
const REQUEST_TIMEOUT_MS = 20_000;
const REQUEST_COUNT = 3;
// Copying the site and stopping the server.
const SETUP_TIMEOUT_MS = 10_000;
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

async function awaitEvent<T>(event: Promise<T>, name: string): Promise<T> {
  const deadline = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    deadline.reject(new Error(`Timed out waiting for ${name}`));
  }, START_TIMEOUT_MS);
  try {
    return await Promise.race([event, deadline.promise]);
  } finally {
    clearTimeout(timer);
  }
}

async function withDevelopmentServer(
  hostname: string,
  exercise: (origin: string) => Promise<void>,
): Promise<void> {
  const testOutput = join(web, "../..", "test-results");
  await mkdir(testOutput, { recursive: true });
  const project = await mkdtemp(join(testOutput, "next-dev-"));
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
    const site = spawn(
      process.execPath,
      [next, "dev", "--hostname", hostname, "--port", "0"],
      {
        cwd: project,
        env: {
          ...process.env,
          ...suiteEnvironment("server"),
          NODE_ENV: "development",
          NEXT_TELEMETRY_DISABLED: "1",
        },
        stdio: ["ignore", "pipe", "inherit"],
      },
    );
    const exited = once(site, "exit");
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
      const origin = await awaitEvent(listening.promise, "Next.js to listen");
      await exercise(origin);
    } finally {
      output.close();
      site.kill();
      await exited;
    }
  } finally {
    await rm(project, { recursive: true, force: true });
  }
}

test.each(["localhost", "127.0.0.1"])(
  "the development server on %s serves public files and complete pages without a file change",
  {
    timeout:
      START_TIMEOUT_MS + REQUEST_COUNT * REQUEST_TIMEOUT_MS + SETUP_TIMEOUT_MS,
  },
  async (hostname) => {
    await withDevelopmentServer(hostname, async (origin): Promise<void> => {
      const response = await fetch(`${origin}${PUBLIC_FILE}`, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      expect(response.ok).toBe(true);
      const direct = await fetch(`${origin}/document/login`, {
        headers: { cookie: "pb-complete-page=true" },
        redirect: "manual",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      expect(direct.status).toBe(HTTP_STATUS.notFound);
      const login = await fetch(`${origin}/login`, {
        headers: { cookie: "pb-complete-page=true; theme=parchment.dark" },
        redirect: "manual",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      expect(login.status).toBe(HTTP_STATUS.ok);
      const html = await login.text();
      expect(html).toMatch(DARK_DOCUMENT);
      expect(html).toContain(">Email me a link</button>");
    });
  },
);
