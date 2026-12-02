import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { IncomingMessage, Server } from "node:http";

const LISTEN_TIMEOUT_MS = 5000;
const TEST_RUN_HEADER = "x-project-buddy-test-run";
const LOOPBACK = "127.0.0.1";

// Listen on a port assigned by the OS. The caller owns the listening server.
async function listenForTests(server: Server): Promise<string> {
  try {
    const listening = once(server, "listening", {
      signal: AbortSignal.timeout(LISTEN_TIMEOUT_MS),
    });
    server.listen(0, LOOPBACK);
    await listening;
    const address = server.address();
    if (address === null || typeof address === "string") {
      throw new Error("The test server did not open a local port");
    }
    return `http://${LOOPBACK}:${address.port.toString(10)}`;
  } catch (error) {
    await server[Symbol.asyncDispose]();
    throw error;
  }
}

// A private URL prefix for HTTP fakes, carried in the URL passed to their
// clients. Only requests with the prefix get a route in the fake.
function testRequestPath(): {
  readonly prefix: string;
  readonly route: (request: IncomingMessage, origin: string) => URL | undefined;
} {
  const prefix = `/${randomUUID()}`;
  return {
    prefix,
    route: (request: IncomingMessage, origin: string): URL | undefined => {
      if (!request.url?.startsWith(`${prefix}/`)) {
        return undefined;
      }
      const url = new URL(request.url, origin);
      if (url.origin !== origin || !url.pathname.startsWith(`${prefix}/`)) {
        return undefined;
      }
      url.pathname = url.pathname.slice(prefix.length);
      return url;
    },
  };
}

function testRequestHeaders(token: string): Record<string, string> {
  return { [TEST_RUN_HEADER]: token };
}

function isTestRequest(request: IncomingMessage, token: string): boolean {
  return request.headers[TEST_RUN_HEADER] === token;
}

export { isTestRequest, listenForTests, testRequestHeaders, testRequestPath };
