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

const { BUDDY_PLAYWRIGHT_RUN_ID: token }: NodeJS.ProcessEnv = process.env;
if (!token) {
  throw new Error("The system test server needs Playwright's run ID");
}

let handle: RequestListener | undefined;
const server = createServer((request, response) => {
  if (!isTestRequest(request, token)) {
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
const origin: string = await listenForTests(server);
try {
  const { port } = new URL(origin);
  // Next normalizes loopback IPs to localhost in middleware URLs.
  // Use the same hostname for the router's origin and the browser's.
  const hostname = "localhost";
  const site = next({
    dev: false,
    hostname,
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
  process.stdout.write(
    `System test site BUDDY_SYSTEM_TEST_ORIGIN=http://${hostname}:${port}\n`,
  );
} catch (error) {
  await server[Symbol.asyncDispose]();
  throw error;
}
