// A release's Vercel API and deployment probes share one local server.
import { once } from "node:events";
import { createServer, type IncomingMessage } from "node:http";
import { z } from "zod";
import { HTTP_STATUS } from "@/http-status.ts";

const LISTEN_TIMEOUT_MS = 3000;
const CANDIDATE_HOST = "candidate.test";
const PRODUCTION_HOST = "production.test";
const UPDATE = z.object({
  items: z.tuple([
    z.object({
      operation: z.literal("upsert"),
      key: z.literal("release"),
      value: z.string(),
    }),
  ]),
});

interface Deployment {
  readonly id: string;
  readonly sha: string;
}

async function recordUpdate(request: IncomingMessage): Promise<string> {
  const chunks: string[] = [];
  request.setEncoding("utf8");
  for await (const chunk of request) {
    chunks.push(z.string().parse(chunk));
  }
  return UPDATE.parse(JSON.parse(chunks.join(""))).items[0].value;
}

async function serveReleaseVercel(
  initial: Deployment,
  candidateId: string,
): Promise<{
  readonly origin: string;
  readonly stage: (id: string) => void;
  readonly promote: (deployment: Deployment) => void;
  readonly rejectNextUpdate: () => void;
  readonly gate: () => string;
  readonly [Symbol.asyncDispose]: () => Promise<void>;
}> {
  let live = initial;
  let candidate = candidateId;
  let state = `open:${initial.id}`;
  let rejectUpdate = false;

  const server = createServer(async (request, response): Promise<void> => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    if (pathname === `/api.vercel.com/v13/deployments/${PRODUCTION_HOST}`) {
      response.end(
        JSON.stringify({
          id: live.id,
          meta: { githubCommitSha: live.sha },
          readyState: "READY",
        }),
      );
      return;
    }
    if (
      pathname === "/api.vercel.com/v1/edge-config/test-config/items" &&
      request.method === "PATCH"
    ) {
      if (rejectUpdate) {
        rejectUpdate = false;
        response.writeHead(HTTP_STATUS.badRequest).end();
        return;
      }
      try {
        state = await recordUpdate(request);
        response.writeHead(HTTP_STATUS.noContent).end();
      } catch {
        response.writeHead(HTTP_STATUS.badRequest).end();
      }
      return;
    }
    if (
      pathname === `/${CANDIDATE_HOST}/login` ||
      pathname === `/${PRODUCTION_HOST}/login`
    ) {
      let { id } = live;
      if (pathname === `/${CANDIDATE_HOST}/login`) {
        id = candidate;
      }
      const { "x-project-buddy-release-probe": probe } = request.headers;
      if (!probe && state === `open:${id}`) {
        response.writeHead(HTTP_STATUS.ok).end();
        return;
      }
      response
        .writeHead(HTTP_STATUS.serviceUnavailable, {
          "x-project-buddy-release": `${id} ${state}`,
        })
        .end();
      return;
    }
    response.writeHead(HTTP_STATUS.notFound).end();
  });
  server.listen(0, "127.0.0.1");
  try {
    await once(server, "listening", {
      signal: AbortSignal.timeout(LISTEN_TIMEOUT_MS),
    });
  } catch (error) {
    await server[Symbol.asyncDispose]();
    throw error;
  }
  const address = server.address();
  if (address === null || typeof address === "string") {
    await server[Symbol.asyncDispose]();
    throw new Error("The fake Vercel did not open a local port.");
  }

  return {
    origin: `http://127.0.0.1:${address.port}`,
    stage: (id: string): void => {
      candidate = id;
    },
    promote: (deployment: Deployment): void => {
      live = deployment;
    },
    rejectNextUpdate: (): void => {
      rejectUpdate = true;
    },
    gate: (): string => state,
    [Symbol.asyncDispose]: (): Promise<void> => server[Symbol.asyncDispose](),
  };
}

export { CANDIDATE_HOST, PRODUCTION_HOST, serveReleaseVercel };
