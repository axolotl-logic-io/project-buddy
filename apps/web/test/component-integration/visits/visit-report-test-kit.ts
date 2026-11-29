// For server tests of the visit report: a report sent the way a page sends
// one, through the proxy and then the route, with the session kit's cookies.
import { NextRequest } from "next/server";
import { POST } from "@/app/api/visits/route.ts";
import { HTTP_STATUS } from "@/http-status.ts";
import { middleware } from "@/middleware.ts";
import { VISIT_REPORT_PATH } from "@/visits/visit-report.ts";
import { requestWithSession } from "../test-database/session-test-kit.ts";

const SITE = "http://localhost:3000";

// The route's answers, as report returns them. A report that adds a date
// names it.
function addedOn(day: string): { outcome: "added"; day: string } {
  return { outcome: "added", day };
}
const KNOWN = { outcome: "known" };
const UNRECORDED = { outcome: "unrecorded" };

// Reports a visit from a page of origin through the proxy and the route,
// as the site's pages do. Answers the route's body, or the status of a
// response that isn't OK, from either.
async function report(origin = SITE): Promise<unknown> {
  function request(): NextRequest {
    return new NextRequest(
      requestWithSession(new URL(VISIT_REPORT_PATH, SITE).href, {
        method: "POST",
        headers: { origin },
      }),
    );
  }
  const gate = await middleware(request());
  if (gate.status !== HTTP_STATUS.ok) {
    return gate.status;
  }
  const response = await POST(request());
  if (response.status !== HTTP_STATUS.ok) {
    return response.status;
  }
  const body: unknown = await response.json();
  return body;
}

export { addedOn, KNOWN, report, UNRECORDED };
