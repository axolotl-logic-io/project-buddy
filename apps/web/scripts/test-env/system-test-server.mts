import type { IncomingMessage, RequestListener } from "node:http";
import { createServer, type Server } from "node:https";
import { HTTP_STATUS } from "../../src/http-status.ts";
import { isTestRequest, listenForTests } from "./test-http.mts";

const MANIFEST = "/manifest.webmanifest";
// Next normalizes loopback IPs to localhost in middleware URLs. Use the
// same hostname for the router's origin and the browser's.
const HOSTNAME = "localhost";

// Chromium can fetch the manifest outside the page's request headers.
// Lighthouse also triggers a CORS fetch whose destination is "empty".
// Both must come from a page on this test server.
function isSameOriginManifest(
  request: IncomingMessage,
  siteOrigin: string,
): boolean {
  const {
    referer,
    "sec-fetch-dest": destination,
    "sec-fetch-mode": mode,
    "sec-fetch-site": site,
  } = request.headers;
  return (
    request.method === "GET" &&
    request.url === MANIFEST &&
    (destination === "manifest" ||
      (destination === "empty" && mode === "cors")) &&
    site === "same-origin" &&
    referer !== undefined &&
    URL.parse(referer)?.origin === siteOrigin
  );
}

interface SystemTestServer {
  readonly origin: string;
  readonly server: Server;
}

async function startSystemTestServer(
  token: string,
  certificate: { readonly cert: Buffer; readonly key: Buffer },
  handle: RequestListener,
): Promise<SystemTestServer> {
  let origin = "";
  const server = createServer(certificate, (request, response) => {
    if (
      !(isTestRequest(request, token) || isSameOriginManifest(request, origin))
    ) {
      response.writeHead(HTTP_STATUS.notFound).end();
      return;
    }
    handle(request, response);
  });
  server.on("upgrade", (_request, socket) => socket.destroy());
  const binding = await listenForTests(server);
  const { port } = new URL(binding);
  origin = `https://${HOSTNAME}:${port}`;
  return { origin, server };
}

export { type SystemTestServer, startSystemTestServer };
