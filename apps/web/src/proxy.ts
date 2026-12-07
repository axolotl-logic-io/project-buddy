import { type NextRequest, NextResponse } from "next/server";
import { readSessionToken, SESSION_COOKIE_NAME } from "@/auth/session-token.ts";
import { systemNow } from "@/clock.ts";
import { readSessionSecret } from "@/env.ts";
import { appErrorResponse } from "@/errors/app-error.ts";
import { HTTP_STATUS } from "@/http-status.ts";
import {
  COMPLETE_PAGE_PATH,
  COMPLETE_ROUTE_PREFIX,
  completePageResponse,
  deliverPage,
} from "@/page-delivery.ts";
import { releaseMaintenance } from "@/release-maintenance.ts";
import { SIGN_IN_PATH } from "@/routes.ts";
import { APPEARANCE_PREFERENCE_PATH } from "@/themes/theme-choice.ts";
import { TIMER_PATH } from "@/timer/schedule.ts";
import { VISIT_REPORT_PATH } from "@/visits/visit-report.ts";

// Next.js requires the request gate in proxy.ts to run on Node.js. In #1547,
// the first cold Sign in paint took 276 ms longer and final headers arrived
// 225 ms later with Node.js.

// The pages anyone may open: signing in, signing up, and the link a
// sign-in email holds, plus Credits. Their Server Actions post to the same
// paths.
const PUBLIC_PATHS: ReadonlySet<string> = new Set([
  SIGN_IN_PATH,
  "/credits",
  "/signup",
  "/login/link",
]);

// Whether anyone may open pathname: a page of PUBLIC_PATHS, or the Timer,
// its setup and every timer link, which people share with others who may
// have no account. A timer link reaches no quest or account data.
function isPublicPath(pathname: string): boolean {
  return (
    PUBLIC_PATHS.has(pathname) ||
    pathname === TIMER_PATH ||
    pathname.startsWith(`${TIMER_PATH}/`)
  );
}

// Every other page and API route requires a session cookie that is signed
// and unexpired. The proxy reads no database: whether the session's user
// and epoch are still current is checked by src/auth/current-user.ts. Without
// one, a page redirects to the sign-in page and an API route answers 401
// with the signed-out case, which the client reports.
export async function proxy(request: NextRequest): Promise<Response> {
  const maintenance = await releaseMaintenance(request);
  if (maintenance !== undefined) {
    return maintenance;
  }
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");
  if (
    pathname === COMPLETE_ROUTE_PREFIX ||
    pathname.startsWith(`${COMPLETE_ROUTE_PREFIX}/`)
  ) {
    return new NextResponse(null, { status: HTTP_STATUS.notFound });
  }
  if (pathname === COMPLETE_PAGE_PATH && request.method === "GET") {
    return completePageResponse(request);
  }
  // These routes read the session themselves. A visit report without one
  // is answered as unrecorded, not refused.
  if (
    pathname === APPEARANCE_PREFERENCE_PATH ||
    pathname === VISIT_REPORT_PATH
  ) {
    return NextResponse.next();
  }
  if (isPublicPath(pathname)) {
    return deliverPage(request);
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await readSessionToken(
    token,
    readSessionSecret(),
    systemNow(),
  );
  if (session !== undefined && isApi) {
    return NextResponse.next();
  }
  if (session !== undefined) {
    return deliverPage(request);
  }

  if (isApi) {
    return appErrorResponse("signed-out", HTTP_STATUS.unauthorized);
  }
  return NextResponse.redirect(new URL(SIGN_IN_PATH, request.url));
}

// Files the proxy never sees, which anyone may fetch: Next's assets, the
// favicon, and the installed app assets, which browsers fetch without the
// session cookie: the manifest and the icons. Paper textures are public too,
// including on sign-in, and so are the sound effects, which a signed-out
// timer plays, and the licences that Credits links to.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest$|icons/|textures/|sounds/|licenses/).*)",
  ],
};
