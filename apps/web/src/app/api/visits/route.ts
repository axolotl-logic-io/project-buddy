import { HTTP_STATUS } from "@/http-status.ts";
import { recordVisit } from "@/visits/record-visit.ts";
import { visitReportResponse } from "@/visits/visit-report.ts";

// A visible signed-in page's visit report (src/visits/visit-report.ts).
// Only this site's pages may send one.
export async function POST(request: Request): Promise<Response> {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return new Response(null, { status: HTTP_STATUS.forbidden });
  }
  return visitReportResponse(await recordVisit());
}
