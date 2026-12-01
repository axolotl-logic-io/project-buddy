import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type ServerResponse } from "node:http";
import { join } from "node:path";
import process from "node:process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, test } from "vitest";
import { HTTP_STATUS } from "@/http-status.ts";

const BUILD_TIMEOUT_MS = 25_000;
const REQUEST_TIMEOUT_MS = 8000;
const EXPECTED_SOURCE_READS = 2;
const NEXT_ADDRESS = /http:\/\/127\.0\.0\.1:(?<port>\d+)/u;
// The site's real config, and the module it reads environment variables
// through, at their paths in the site.
const CONFIG_FILES = ["next.config.ts", "src/env.ts"];
// The site's tsconfig.json setting the config's `.ts` imports need. Next's
// type check adds its defaults to the rest.
const TSCONFIG = JSON.stringify({
  compilerOptions: { allowImportingTsExtensions: true },
});
const PATCH_DIRECTORY = "scripts/dependencies";
const PATCH_FILES = [
  "next-cache-commonjs.patch",
  "next-cache-esm.patch",
  "patch-next-cache.mts",
];
const execute = promisify(execFile);
const next = fileURLToPath(import.meta.resolve("next/dist/bin/next"));
const web = fileURLToPath(new URL("../../../../", import.meta.url));

function requestSignal(): AbortSignal {
  return AbortSignal.timeout(REQUEST_TIMEOUT_MS);
}

async function awaitEvent<T>(event: Promise<T>, name: string): Promise<T> {
  const deadline = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    deadline.reject(new Error(`Timed out waiting for ${name}`));
  }, REQUEST_TIMEOUT_MS);
  try {
    return await Promise.race([event, deadline.promise]);
  } finally {
    clearTimeout(timer);
  }
}

async function read(origin: string): Promise<string> {
  const response = await fetch(origin, { signal: requestSignal() });
  if (!response.ok) {
    throw new Error(`Reading the cached value returned ${response.status}`);
  }
  return await response.text();
}

test("an HTTP request after expiry sees the new value during an older cache fill", {
  timeout: 55_000,
}, async () => {
  const testOutput = join(web, "../..", "test-results");
  await mkdir(testOutput, { recursive: true });
  const project = await mkdtemp(join(testOutput, "next-cache-"));
  const runPath = randomUUID();
  const route = join(project, "app", runPath);
  const selected = Promise.withResolvers<ServerResponse>();
  // Other programs may request any port that opens on this machine, as the
  // T3 Code app does to find web servers. Only a request for this path is the
  // site's fill.
  const fillPath = `/${randomUUID()}`;
  let value = "old";
  let sourceReads = 0;
  const source = createServer((request, response): void => {
    if (request.url !== fillPath) {
      response.statusCode = HTTP_STATUS.notFound;
      response.end();
      return;
    }
    sourceReads += 1;
    if (value === "old") {
      selected.resolve(response);
      return;
    }
    response.end(value);
  });
  try {
    const patchDirectory = join(project, PATCH_DIRECTORY);
    await Promise.all([
      mkdir(route, { recursive: true }),
      mkdir(join(project, "src")),
      mkdir(patchDirectory, { recursive: true }),
    ]);
    await Promise.all([
      copyFile(
        new URL("./fixtures/cache-race-route.ts", import.meta.url),
        join(route, "route.ts"),
      ),
      ...CONFIG_FILES.map((file) =>
        copyFile(join(web, file), join(project, file)),
      ),
      writeFile(join(project, "package.json"), '{"private":true}\n'),
      writeFile(join(project, "tsconfig.json"), TSCONFIG),
      ...PATCH_FILES.map((file) =>
        copyFile(join(web, PATCH_DIRECTORY, file), join(patchDirectory, file)),
      ),
    ]);
    const env = {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PRIVATE_DEBUG_CACHE: "1",
    };
    await execute(process.execPath, [next, "build"], {
      cwd: project,
      env,
      timeout: BUILD_TIMEOUT_MS,
    });
    source.listen(0, "127.0.0.1");
    await once(source, "listening", { signal: requestSignal() });
    const address = source.address();
    if (address === null || typeof address === "string") {
      throw new Error("The test value server has no port");
    }
    const sourceOrigin = `http://127.0.0.1:${address.port}`;
    // A request from outside the site, sent first as a port probe would be,
    // must not be taken for the site's fill.
    const probe = await fetch(sourceOrigin, { signal: requestSignal() });
    expect(probe.status).toBe(HTTP_STATUS.notFound);
    const site = spawn(
      process.execPath,
      [next, "start", "--hostname", "127.0.0.1", "--port", "0"],
      { cwd: project, env, stdio: ["ignore", "pipe", "inherit"] },
    );
    const exited = once(site, "exit");
    const output = createInterface({ input: site.stdout });
    const listening = Promise.withResolvers<string>();
    const joined = Promise.withResolvers<void>();
    output.on("line", (line): void => {
      const { port } = NEXT_ADDRESS.exec(line)?.groups ?? {};
      if (port !== undefined) {
        listening.resolve(`http://127.0.0.1:${port}`);
      }
      if (line.includes("joining pending cross-request invocation")) {
        joined.resolve();
      }
    });
    try {
      const origin = await awaitEvent(listening.promise, "Next.js to listen");
      const wrongRoute = await fetch(origin, { signal: requestSignal() });
      expect(wrongRoute.status).toBe(HTTP_STATUS.notFound);

      const url = new URL(runPath, origin);
      url.searchParams.set("origin", `${sourceOrigin}${fillPath}`);
      const before = read(url.href);
      const reads = [before];
      before.catch(() => undefined);
      try {
        const oldResponse = await awaitEvent(selected.promise, "the old read");
        value = "new";
        const write = await fetch(url, {
          method: "POST",
          signal: requestSignal(),
        });
        expect(write.status).toBe(HTTP_STATUS.noContent);

        const after = read(url.href);
        reads.push(after);
        after.catch(() => undefined);
        await awaitEvent(joined.promise, "the second read to share the fill");
        oldResponse.end("old");
        expect(await Promise.all(reads)).toEqual(["old", "new"]);
        expect(await read(url.href)).toBe("new");
        expect(sourceReads).toBe(EXPECTED_SOURCE_READS);
      } finally {
        source.closeAllConnections();
        await Promise.allSettled(reads);
      }
    } finally {
      output.close();
      site.kill();
      await exited;
    }
  } finally {
    source.close();
    await rm(project, { recursive: true, force: true });
  }
});
