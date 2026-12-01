import type {
  IncomingMessage,
  RequestListener,
  ServerResponse,
} from "node:http";
import process from "node:process";
import next from "next";
import { HTTP_STATUS } from "../../src/http-status.ts";
import {
  type SystemTestServer,
  startSystemTestServer,
} from "./system-test-server.mts";

const { BUDDY_PLAYWRIGHT_RUN_ID: token }: NodeJS.ProcessEnv = process.env;
if (!token) {
  throw new Error("The system test server needs Playwright's run ID");
}

let handle: RequestListener | undefined;
const { origin, server }: SystemTestServer = await startSystemTestServer(
  token,
  (request, response) => {
    if (handle === undefined) {
      response.writeHead(HTTP_STATUS.serviceUnavailable).end();
      return;
    }
    handle(request, response);
  },
);
try {
  const { hostname, port } = new URL(origin);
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
  process.stdout.write(`System test site BUDDY_SYSTEM_TEST_ORIGIN=${origin}\n`);
} catch (error) {
  await server[Symbol.asyncDispose]();
  throw error;
}
