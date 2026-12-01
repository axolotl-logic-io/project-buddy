import { once } from "node:events";
import { createServer, type ServerResponse } from "node:http";
import { expect, test } from "vitest";
import { HTTP_STATUS } from "@/http-status.ts";
import {
  awaitEvent,
  withNextProject,
} from "../../../support/next-project/next-project-test-kit.ts";

const REQUEST_TIMEOUT_MS = 8000;
const EXPECTED_SOURCE_READS = 2;

function requestSignal(): AbortSignal {
  return AbortSignal.timeout(REQUEST_TIMEOUT_MS);
}

async function read(origin: string): Promise<string> {
  const response = await fetch(origin, { signal: requestSignal() });
  if (!response.ok) {
    throw new Error(`Reading the cached value returned ${response.status}`);
  }
  return await response.text();
}

test("an HTTP request after expiry sees the new value during an older cache fill", {
  timeout: 90_000,
}, async () => {
  const selected = Promise.withResolvers<ServerResponse>();
  let value = "old";
  let sourceReads = 0;
  const source = createServer((_request, response): void => {
    sourceReads += 1;
    if (value === "old") {
      selected.resolve(response);
      return;
    }
    response.end(value);
  });
  source.listen(0, "127.0.0.1");
  try {
    await once(source, "listening", { signal: requestSignal() });
    const address = source.address();
    if (address === null || typeof address === "string") {
      throw new Error("The test value server has no port");
    }
    const joined = Promise.withResolvers<void>();
    await withNextProject(
      {
        name: "next-cache-",
        files: {
          "app/route.ts": new URL(
            "./fixtures/cache-race-route.ts",
            import.meta.url,
          ),
        },
        env: { NEXT_PRIVATE_DEBUG_CACHE: "1" },
        onLine: (line: string): void => {
          if (line.includes("joining pending cross-request invocation")) {
            joined.resolve();
          }
        },
      },
      async (origin): Promise<void> => {
        const url = new URL(origin);
        url.searchParams.set("origin", `http://127.0.0.1:${address.port}`);
        const before = read(url.href);
        const reads = [before];
        before.catch(() => undefined);
        try {
          const oldResponse = await awaitEvent(
            selected.promise,
            "the old read",
          );
          value = "new";
          const write = await fetch(origin, {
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
      },
    );
  } finally {
    source.close();
  }
});
