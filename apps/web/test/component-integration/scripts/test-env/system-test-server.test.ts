import { mkdtemp, rm } from "node:fs/promises";
import { request } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, expect, test } from "vitest";
import { createSystemTestCertificate } from "../../../../scripts/test-env/system-test-certificate.mts";
import { startSystemTestServer } from "../../../../scripts/test-env/system-test-server.mts";
import { testRequestHeaders } from "../../../../scripts/test-env/test-http.mts";
import { HTTP_STATUS } from "../../../../src/http-status.ts";
import { REPOSITORY_TEST_TIMEOUT_MS } from "../../../support/test-timeouts.mts";

const PUBLIC_FILE = "/icons/favicon.svg";
const MANIFEST = "/manifest.webmanifest";
const token = crypto.randomUUID();
let origin: string;
let ca: Buffer;

beforeAll(async () => {
  const directory = await mkdtemp(join(tmpdir(), "buddy-system-tls-"));
  try {
    const certificate = createSystemTestCertificate(directory);
    ca = certificate.cert;
    // The listener decides whether the site's handler sees the request.
    const { origin: siteOrigin, server } = await startSystemTestServer(
      token,
      certificate,
      (_request, response) => {
        response.writeHead(HTTP_STATUS.ok).end();
      },
    );
    origin = siteOrigin;
    return async (): Promise<void> => {
      await server[Symbol.asyncDispose]();
    };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

function requestStatus(
  path: string,
  headers: Record<string, string> = {},
  options: Pick<RequestInit, "method" | "mode"> = {},
): Promise<number> {
  return new Promise((resolve, reject) => {
    const client = request(
      new URL(path, origin),
      {
        ca,
        headers: { "sec-fetch-mode": options.mode ?? "cors", ...headers },
        method: options.method,
        signal: AbortSignal.timeout(REPOSITORY_TEST_TIMEOUT_MS),
      },
      (response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
      },
    );
    client.on("error", reject);
    client.end();
  });
}

test("serves the system site over HTTPS on localhost", async () => {
  expect(new URL(origin).protocol).toBe("https:");
  expect(new URL(origin).hostname).toBe("localhost");
  expect(await requestStatus(PUBLIC_FILE, testRequestHeaders(token))).toBe(
    HTTP_STATUS.ok,
  );
});

test("requires the test runner's header on site requests", async () => {
  expect(await requestStatus(PUBLIC_FILE)).toBe(HTTP_STATUS.notFound);
  expect(
    await requestStatus(PUBLIC_FILE, testRequestHeaders(crypto.randomUUID())),
  ).toBe(HTTP_STATUS.notFound);
  expect(await requestStatus(PUBLIC_FILE, testRequestHeaders(token))).toBe(
    HTTP_STATUS.ok,
  );
});

test("accepts Chromium's unmarked manifest request only from this site", async () => {
  const devToolsHeaders = {
    "sec-fetch-dest": "manifest",
    "sec-fetch-site": "same-origin",
  };
  expect(
    await requestStatus(MANIFEST, {
      ...devToolsHeaders,
      referer: "http://localhost/",
    }),
  ).toBe(HTTP_STATUS.notFound);

  const referer = new URL("/login", origin).href;
  expect(await requestStatus(MANIFEST, { referer })).toBe(HTTP_STATUS.notFound);
  expect(
    await requestStatus(PUBLIC_FILE, { ...devToolsHeaders, referer }),
  ).toBe(HTTP_STATUS.notFound);
  expect(await requestStatus(MANIFEST, { ...devToolsHeaders, referer })).toBe(
    HTTP_STATUS.ok,
  );
});

test("accepts the audit's same-origin CORS manifest fetch", async () => {
  const headers = {
    "sec-fetch-dest": "empty",
    "sec-fetch-site": "same-origin",
    referer: new URL("/", origin).href,
  };
  expect(await requestStatus(MANIFEST, headers)).toBe(HTTP_STATUS.ok);
  expect(await requestStatus(MANIFEST)).toBe(HTTP_STATUS.notFound);
  expect(await requestStatus(MANIFEST, headers, { method: "POST" })).toBe(
    HTTP_STATUS.notFound,
  );
  expect(await requestStatus(PUBLIC_FILE, headers)).toBe(HTTP_STATUS.notFound);
  expect(await requestStatus(`${MANIFEST}?probe=1`, headers)).toBe(
    HTTP_STATUS.notFound,
  );
  expect(await requestStatus(MANIFEST, headers, { mode: "no-cors" })).toBe(
    HTTP_STATUS.notFound,
  );
  expect(
    await requestStatus(MANIFEST, {
      ...headers,
      "sec-fetch-site": "same-site",
    }),
  ).toBe(HTTP_STATUS.notFound);
  expect(
    await requestStatus(MANIFEST, { ...headers, referer: "http://localhost/" }),
  ).toBe(HTTP_STATUS.notFound);
  const { referer: _referer, ...noReferer } = headers;
  expect(await requestStatus(MANIFEST, noReferer)).toBe(HTTP_STATUS.notFound);
});
