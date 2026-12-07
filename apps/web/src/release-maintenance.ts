import { apiProblem } from "@/api/api-problem.ts";
import { constantTimeEqual } from "@/auth/hmac.ts";
import { readVercelBypassSecretIfSet } from "@/env.ts";
import { appErrorResponse, userMessage } from "@/errors/app-error.ts";
import { HTTP_STATUS } from "@/http-status.ts";
import { SUBMISSION_PROBLEM } from "@/page-delivery.ts";
import { SMOKE_HEADER } from "@/release-headers.ts";
import { releaseState } from "@/release-state.ts";

const RELEASE_PROBE_HEADER = "x-project-buddy-release-probe";
const ZOTERO_CALLBACK_PATH = "/api/zotero/callback";

function isRead(method: string, pathname: string): boolean {
  // App pages and normal GET handlers only read. Next also runs a GET handler
  // for HEAD when the route has no HEAD handler of its own.
  return (
    (method === "GET" || method === "HEAD" || method === "OPTIONS") &&
    pathname !== ZOTERO_CALLBACK_PATH &&
    pathname !== `${ZOTERO_CALLBACK_PATH}/`
  );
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

function updatingResponse(
  request: Request,
  url: URL,
  probe: boolean,
): Response {
  if (!probe && url.pathname.startsWith("/api/v1/")) {
    return apiProblem("updating", userMessage("updating"));
  }
  if (
    !(probe || request.headers.has("next-action")) &&
    request.headers.get("accept")?.includes("text/html") === true
  ) {
    // A document submission has already left the page. Show the notice in
    // the site frame. The OAuth callback URL holds one-use credentials.
    if (url.pathname.startsWith("/api/")) {
      url.pathname = "/";
      url.search = "";
    }
    url.searchParams.set(SUBMISSION_PROBLEM, "updating");
    return new Response(null, {
      status: HTTP_STATUS.seeOther,
      headers: { location: url.href },
    });
  }
  const response = appErrorResponse("updating", HTTP_STATUS.serviceUnavailable);
  // Next converts this exact media type into the action's rejected Error.
  response.headers.set("content-type", "text/plain");
  return response;
}

// Reads can reach any deployment. A write can reach only the deployment
// named by an open state, with no exception for a smoke check.
async function releaseMaintenance(
  request: Request,
): Promise<Response | undefined> {
  const url = new URL(request.url);
  const read = isRead(request.method, url.pathname);
  const probe = request.headers.get(RELEASE_PROBE_HEADER) === "1";
  if (read && !probe && !request.headers.has(SMOKE_HEADER)) {
    return;
  }
  const release = await releaseState(request);
  if (release === undefined) {
    return;
  }
  const { deployment, state } = release;
  if (!probe) {
    if (deployment !== undefined && state === `open:${deployment}`) {
      return;
    }
    // The release smoke check also verifies that production sees the
    // verification state before it checks the signed-out pages.
    if (read && !(await isSmokeCheck(request))) {
      return;
    }
    if (read && deployment !== undefined && state === `verify:${deployment}`) {
      return;
    }
  }
  const response = updatingResponse(request, url, probe);
  response.headers.set("cache-control", "no-store");
  if (response.status === HTTP_STATUS.serviceUnavailable) {
    response.headers.set("retry-after", "60");
  }
  if (deployment !== undefined && state !== undefined) {
    response.headers.set("x-project-buddy-release", `${deployment} ${state}`);
  }
  return response;
}

export { releaseMaintenance };
