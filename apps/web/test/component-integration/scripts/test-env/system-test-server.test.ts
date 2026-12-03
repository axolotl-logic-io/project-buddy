import { rm } from "node:fs/promises";
import { request } from "node:https";
import { beforeAll, describe, expect, test } from "vitest";
import { createSystemTestCertificate } from "../../../../scripts/test-env/system-test-certificate.mts";
import { startSystemTestServer } from "../../../../scripts/test-env/system-test-server.mts";
import { testRequestHeaders } from "../../../../scripts/test-env/test-http.mts";
import { HTTP_STATUS } from "../../../../src/http-status.ts";
import { scratchDirectory } from "../../../support/scratch-directory.mts";
import { REPOSITORY_TEST_BUDGET } from "../../../support/test-timeouts.mts";

const PUBLIC_FILE = "/icons/favicon.svg";
const MANIFEST = "/manifest.webmanifest";
const token = crypto.randomUUID();
let origin: string;
let ca: Buffer;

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
        signal: AbortSignal.timeout(REPOSITORY_TEST_BUDGET.timeout),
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

describe("system test server", () => {
  beforeAll(async () => {
    const directory = scratchDirectory("buddy-system-tls");
    try {
      const certificate = await createSystemTestCertificate(directory);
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

  test("serves the system site over HTTPS on localhost", async () => {
    expect(new URL(origin).protocol).toBe("https:");
    expect(new URL(origin).hostname).toBe("localhost");
    await expect(
      requestStatus(PUBLIC_FILE, testRequestHeaders(token)),
    ).resolves.toBe(HTTP_STATUS.ok);
  });

  test("requires the test runner's header on site requests", async () => {
    await expect(requestStatus(PUBLIC_FILE)).resolves.toBe(
      HTTP_STATUS.notFound,
    );
    await expect(
      requestStatus(PUBLIC_FILE, testRequestHeaders(crypto.randomUUID())),
    ).resolves.toBe(HTTP_STATUS.notFound);
    await expect(
      requestStatus(PUBLIC_FILE, testRequestHeaders(token)),
    ).resolves.toBe(HTTP_STATUS.ok);
  });

  test("accepts Chromium's unmarked manifest request only from this site", async () => {
    const devToolsHeaders = {
      "sec-fetch-dest": "manifest",
      "sec-fetch-site": "same-origin",
    };

    await expect(
      requestStatus(MANIFEST, {
        ...devToolsHeaders,
        referer: "http://localhost/",
      }),
    ).resolves.toBe(HTTP_STATUS.notFound);

    const referer = new URL("/login", origin).href;

    await expect(requestStatus(MANIFEST, { referer })).resolves.toBe(
      HTTP_STATUS.notFound,
    );
    await expect(
      requestStatus(PUBLIC_FILE, { ...devToolsHeaders, referer }),
    ).resolves.toBe(HTTP_STATUS.notFound);
    await expect(
      requestStatus(MANIFEST, { ...devToolsHeaders, referer }),
    ).resolves.toBe(HTTP_STATUS.ok);
  });

  test("accepts the Lighthouse run's same-origin CORS manifest fetch", async () => {
    const headers = {
      "sec-fetch-dest": "empty",
      "sec-fetch-site": "same-origin",
      referer: new URL("/", origin).href,
    };

    await expect(requestStatus(MANIFEST, headers)).resolves.toBe(
      HTTP_STATUS.ok,
    );
    await expect(requestStatus(MANIFEST)).resolves.toBe(HTTP_STATUS.notFound);
    await expect(
      requestStatus(MANIFEST, headers, { method: "POST" }),
    ).resolves.toBe(HTTP_STATUS.notFound);
    await expect(requestStatus(PUBLIC_FILE, headers)).resolves.toBe(
      HTTP_STATUS.notFound,
    );
    await expect(requestStatus(`${MANIFEST}?probe=1`, headers)).resolves.toBe(
      HTTP_STATUS.notFound,
    );
    await expect(
      requestStatus(MANIFEST, headers, { mode: "no-cors" }),
    ).resolves.toBe(HTTP_STATUS.notFound);
    await expect(
      requestStatus(MANIFEST, {
        ...headers,
        "sec-fetch-site": "same-site",
      }),
    ).resolves.toBe(HTTP_STATUS.notFound);
    await expect(
      requestStatus(MANIFEST, { ...headers, referer: "http://localhost/" }),
    ).resolves.toBe(HTTP_STATUS.notFound);

    const { referer: _referer, ...noReferer } = headers;

    await expect(requestStatus(MANIFEST, noReferer)).resolves.toBe(
      HTTP_STATUS.notFound,
    );
  });
});
