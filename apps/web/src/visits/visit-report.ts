// How a page reports a signed-in visit: a POST with no body to
// VISIT_REPORT_PATH, a route handler. The page sends it with fetch, outside
// the App Router's queue of actions and navigations, so the page hydrates
// while the report is in flight, however long the server takes.
import { HTTP_STATUS } from "@/http-status.ts";

const VISIT_REPORT_PATH = "/api/visits";

// What the server made of a report: it added today's date, the date was
// known, the session is gone, or the date could not be recorded.
type VisitOutcome = "added" | "known" | "signed-out" | "unavailable";

const OUTCOME_STATUS: Readonly<Record<VisitOutcome, number>> = {
  added: HTTP_STATUS.created,
  known: HTTP_STATUS.noContent,
  "signed-out": HTTP_STATUS.unauthorized,
  unavailable: HTTP_STATUS.serviceUnavailable,
};

// The route's answer to a report with outcome.
function visitReportResponse(outcome: VisitOutcome): Response {
  return new Response(null, { status: OUTCOME_STATUS[outcome] });
}

// Reports a visit from the browser. Answers whether it added today's date,
// the date was already known, or nothing was recorded, as when the request
// failed or the session ended. Never throws.
async function reportVisit(): Promise<"added" | "known" | "unrecorded"> {
  const response = await fetch(VISIT_REPORT_PATH, { method: "POST" }).catch(
    () => undefined,
  );
  if (response?.status === HTTP_STATUS.created) {
    return "added";
  }
  if (response?.status === HTTP_STATUS.noContent) {
    return "known";
  }
  return "unrecorded";
}

export type { VisitOutcome };
export { reportVisit, VISIT_REPORT_PATH, visitReportResponse };
