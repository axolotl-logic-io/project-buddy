import { type NextRequest, NextResponse } from "next/server";
import { readSessionToken, SESSION_COOKIE_NAME } from "@/auth/session-token.ts";
import { systemNow } from "@/clock.ts";
import { readSessionSecret } from "@/env.ts";
import { HTTP_STATUS } from "@/http-status.ts";
import { releaseMaintenance } from "@/release-maintenance.ts";
import { PAGE_ADDRESS_HEADER, SIGN_IN_PATH } from "@/routes.ts";
import { TIMER_PATH } from "@/timer/schedule.ts";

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

// Private pages require a signed, unexpired session cookie. The page checks
// the current user and session epoch. API routes handle their own sessions.
export async function proxy(request: NextRequest): Promise<Response> {
  const maintenance = await releaseMaintenance(request);
  if (maintenance !== undefined) {
    return maintenance;
  }
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }
  const headers = new Headers(request.headers);
  const address = request.nextUrl.clone();
  address.searchParams.delete("_rsc");
  headers.set(PAGE_ADDRESS_HEADER, `${pathname}${address.search}`);
  if (isPublicPath(pathname)) {
    return NextResponse.next({ request: { headers } });
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await readSessionToken(
    token,
    readSessionSecret(),
    systemNow(),
  );
  if (session !== undefined) {
    return NextResponse.next({ request: { headers } });
  }

  // A private page segment has no counterpart on the sign-in page.
  if (request.method === "GET" && headers.has("next-router-segment-prefetch")) {
    return new Response(null, {
      status: HTTP_STATUS.noContent,
      headers: { "Cache-Control": "private, no-store" },
    });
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
