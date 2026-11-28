import { z } from "zod";
import { constantTimeEqual } from "./auth/hmac.ts";
import {
  isProductionDeployment,
  readDeploymentId,
  readReleaseConfigUrl,
  readVercelBypassSecretIfSet,
} from "./env.ts";
import { HTTP_STATUS } from "./http-status.ts";
import { UPGRADE_COPY } from "./ui/copy/upgrade.ts";

const RELEASE_STATE_FORM = /^(?:closed|verify|open):dpl_[A-Za-z0-9]+$/u;
const RELEASE_STATE = z.string().regex(RELEASE_STATE_FORM);
const TRAILING_SLASH = /\/$/u;
const CONFIG_READ_TIMEOUT_MS = 3000;
const SMOKE_HEADER = "x-project-buddy-release-smoke";

async function readReleaseState(): Promise<string | undefined> {
  const connection = readReleaseConfigUrl();
  if (connection === undefined) {
    return undefined;
  }
  try {
    const url = new URL(connection);
    const token = url.searchParams.get("token");
    if (url.origin !== "https://edge-config.vercel.com" || !token) {
      return undefined;
    }
    url.search = "";
    url.pathname = `${url.pathname.replace(TRAILING_SLASH, "")}/item/release`;
    const response = await fetch(url, {
      cache: "no-store",
      headers: { authorization: `Bearer ${token}` },
      redirect: "error",
      signal: AbortSignal.timeout(CONFIG_READ_TIMEOUT_MS),
    });
    if (response.ok) {
      return RELEASE_STATE.safeParse(await response.json()).data;
    }
    await response.body?.cancel();
  } catch {
    // The connection URL holds a read token. Keep errors from fetch private.
  }
  return undefined;
}

function isSmokeCheck(request: Request): Promise<boolean> {
  const secret = readVercelBypassSecretIfSet();
  const supplied = request.headers.get(SMOKE_HEADER);
  if (
    request.method !== "GET" ||
    request.headers.has("cookie") ||
    secret === undefined ||
    supplied === null
  ) {
    return Promise.resolve(false);
  }
  return constantTimeEqual(supplied, secret);
}

function upgradeResponse(request: Request): Response {
  const headers = new Headers({
    "cache-control": "no-store",
    "retry-after": "60",
  });
  const acceptsHtml = request.headers.get("accept")?.includes("text/html");
  if (request.method === "GET" && acceptsHtml === true) {
    headers.set("content-type", "text/html; charset=utf-8");
    return new Response(
      `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${UPGRADE_COPY.title}</title></head>
<body><main><h1>${UPGRADE_COPY.title}</h1><p>${UPGRADE_COPY.body}</p></main></body></html>`,
      { status: HTTP_STATUS.serviceUnavailable, headers },
    );
  }
  headers.set("content-type", "text/plain; charset=utf-8");
  return new Response(`${UPGRADE_COPY.title}. ${UPGRADE_COPY.body}`, {
    status: HTTP_STATUS.serviceUnavailable,
    headers,
  });
}

// Only the deployment named in release state may serve requests. Verification
// temporarily allows signed-out smoke GETs on the new build.
async function releaseMaintenance(
  request: Request,
): Promise<Response | undefined> {
  if (!isProductionDeployment()) {
    return;
  }
  const deployment = readDeploymentId();
  const state = await readReleaseState();
  // A probe can ask an open deployment to show its gate without affecting
  // other requests. The release uses this to identify the legacy build.
  const probe = request.headers.get("x-project-buddy-release-probe") === "1";
  if (deployment !== undefined && !probe) {
    if (state === `open:${deployment}`) {
      return;
    }
    if (state === `verify:${deployment}` && (await isSmokeCheck(request))) {
      return;
    }
  }
  const response = upgradeResponse(request);
  if (deployment !== undefined && state !== undefined) {
    response.headers.set("x-project-buddy-release", `${deployment} ${state}`);
  }
  return response;
}

export { releaseMaintenance, SMOKE_HEADER };
