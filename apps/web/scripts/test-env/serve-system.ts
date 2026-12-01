import {
  createServer,
  type IncomingMessage,
  type RequestListener,
  type ServerResponse,
} from "node:http";
import process from "node:process";
import next from "next";
import { HTTP_STATUS } from "../../src/http-status.ts";
import { isTestRequest, listenForTests } from "./test-http.mts";

const MANIFEST = "/manifest.webmanifest";
// Next normalizes loopback IPs to localhost in middleware URLs. Use the
// same hostname for the router's origin and the browser's.
const HOSTNAME = "localhost";

const { BUDDY_PLAYWRIGHT_RUN_ID: token }: NodeJS.ProcessEnv = process.env;
if (!token) {
  throw new Error("The system test server needs Playwright's run ID");
}

// Chromium can fetch the manifest outside the page's request headers
// during an audit. Only accept that fetch from a page on this test server.
function isSameOriginManifest(
  request: IncomingMessage,
  siteOrigin: string,
): boolean {
  const {
    referer,
    "sec-fetch-dest": destination,
    "sec-fetch-site": site,
  } = request.headers;
  return (
    request.method === "GET" &&
    request.url === MANIFEST &&
    destination === "manifest" &&
    site === "same-origin" &&
    referer !== undefined &&
    URL.parse(referer)?.origin === siteOrigin
  );
}

let handle: RequestListener | undefined;
let origin = "";
const server = createServer((request, response) => {
  if (
    !(isTestRequest(request, token) || isSameOriginManifest(request, origin))
  ) {
    response.writeHead(HTTP_STATUS.notFound).end();
    return;
  }
  if (handle === undefined) {
    response.writeHead(HTTP_STATUS.serviceUnavailable).end();
    return;
  }
  handle(request, response);
});
server.on("upgrade", (_request, socket) => socket.destroy());
const binding: string = await listenForTests(server);
try {
  const { port } = new URL(binding);
  origin = `http://${HOSTNAME}:${port}`;
  const site = next({
    dev: false,
    hostname: HOSTNAME,
    port: Number(port),
    httpServer: server,
  });
  await site.prepare();
  const nextRequest = site.getRequestHandler();
  handle = (request: IncomingMessage, response: ServerResponse): void => {
    nextRequest(request, response).catch((error: unknown) => {
      console.error(error);
      response.destroy();
    });
  };
  process.stdout.write(`System test site BUDDY_SYSTEM_TEST_ORIGIN=${origin}\n`);
} catch (error) {
  await server[Symbol.asyncDispose]();
  throw error;
}
