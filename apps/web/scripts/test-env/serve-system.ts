import type {
  IncomingMessage,
  RequestListener,
  ServerResponse,
} from "node:http";
import process from "node:process";
import { setDefaultCACertificates } from "node:tls";
import next from "next";
import { processSetting } from "../../../../scripts/node-environment.ts";
import { HTTP_STATUS } from "../../src/http-status.ts";
import {
  createSystemTestCertificate,
  type SystemTestCertificate,
} from "./system-test-certificate.mts";
import {
  type SystemTestServer,
  startSystemTestServer,
} from "./system-test-server.mts";

const token = processSetting("systemRunId");
if (token === undefined || token === "") {
  throw new Error("The system test server needs Playwright's run ID");
}

const certificate: SystemTestCertificate = await createSystemTestCertificate(
  `playwright-runs/${token}`,
);
// Next fetches this same site to resolve Server Action redirects.
setDefaultCACertificates([certificate.cert]);
let handle: RequestListener | undefined;
const { origin, server }: SystemTestServer = await startSystemTestServer(
  token,
  certificate,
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
  process.stdout.write(
    `System test site BUDDY_SYSTEM_TEST_ORIGIN=${origin} NODE_EXTRA_CA_CERTS=${certificate.path}\n`,
  );
} catch (error) {
  await server[Symbol.asyncDispose]();
  throw error;
}
