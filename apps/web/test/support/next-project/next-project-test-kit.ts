// A small Next project built and served with the site's own config and
// dependency patches (next.config.ts, scripts/dependencies), for tests of
// what those patches change in Next's build. The caller gives the app's
// files. The project lives in a temporary folder that is removed after.
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { copyFile, cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import process from "node:process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const BUILD_TIMEOUT_MS = 60_000;
const START_TIMEOUT_MS = 8000;
const NEXT_ADDRESS = /http:\/\/127\.0\.0\.1:(?<port>\d+)/u;
// The site's config, and the module it reads environment variables
// through, at their paths in the site.
const CONFIG_FILES = ["next.config.ts", "src/env.ts"];
// The loaders the config names, and the patches they apply.
const PATCH_DIRECTORY = "scripts/dependencies";
// The site's tsconfig.json setting the config's `.ts` imports need. Next's
// type check adds its defaults to the rest.
const TSCONFIG = JSON.stringify({
  compilerOptions: { allowImportingTsExtensions: true },
});
const execute = promisify(execFile);
const next = fileURLToPath(import.meta.resolve("next/dist/bin/next"));
const web = fileURLToPath(new URL("../../../", import.meta.url));

interface NextProjectOptions {
  // Names the temporary folder.
  readonly name: string;
  // Each app file's path in the project, and the file to copy there.
  readonly files: Readonly<Record<string, URL>>;
  // Variables for the build and the server beyond the test's own.
  readonly env?: Readonly<Record<string, string>>;
  // Called with each line the server prints.
  readonly onLine?: (line: string) => void;
}

// Waits for event, failing after deadlineMs with name in the error.
async function awaitEvent<T>(
  event: Promise<T>,
  name: string,
  deadlineMs = START_TIMEOUT_MS,
): Promise<T> {
  const deadline = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    deadline.reject(new Error(`Timed out waiting for ${name}`));
  }, deadlineMs);
  try {
    return await Promise.race([event, deadline.promise]);
  } finally {
    clearTimeout(timer);
  }
}

// Builds the project, serves it on a free loopback port, and calls use
// with its origin. Stops the server and removes the project after, however
// use ends.
async function withNextProject(
  { name, files, env: extraEnv = {}, onLine }: NextProjectOptions,
  use: (origin: string) => Promise<void>,
): Promise<void> {
  const testOutput = join(web, "../..", "test-results");
  await mkdir(testOutput, { recursive: true });
  const project = await mkdtemp(join(testOutput, name));
  try {
    await Promise.all([
      cp(join(web, PATCH_DIRECTORY), join(project, PATCH_DIRECTORY), {
        recursive: true,
      }),
      ...[...CONFIG_FILES, ...Object.keys(files)].map((file) =>
        mkdir(dirname(join(project, file)), { recursive: true }),
      ),
    ]);
    await Promise.all([
      ...CONFIG_FILES.map((file) =>
        copyFile(join(web, file), join(project, file)),
      ),
      ...Object.entries(files).map(([file, source]) =>
        copyFile(source, join(project, file)),
      ),
      writeFile(join(project, "package.json"), '{"private":true}\n'),
      writeFile(join(project, "tsconfig.json"), TSCONFIG),
    ]);
    const env = {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: "1",
      ...extraEnv,
    };
    await execute(process.execPath, [next, "build"], {
      cwd: project,
      env,
      timeout: BUILD_TIMEOUT_MS,
    });
    const site = spawn(
      process.execPath,
      [next, "start", "--hostname", "127.0.0.1", "--port", "0"],
      { cwd: project, env, stdio: ["ignore", "pipe", "inherit"] },
    );
    const exited = once(site, "exit");
    const output = createInterface({ input: site.stdout });
    const listening = Promise.withResolvers<string>();
    output.on("line", (line): void => {
      const { port } = NEXT_ADDRESS.exec(line)?.groups ?? {};
      if (port !== undefined) {
        listening.resolve(`http://127.0.0.1:${port}`);
      }
      onLine?.(line);
    });
    try {
      await use(await awaitEvent(listening.promise, "Next.js to listen"));
    } finally {
      output.close();
      site.kill();
      await exited;
    }
  } finally {
    await rm(project, { recursive: true, force: true });
  }
}

export { awaitEvent, withNextProject };
