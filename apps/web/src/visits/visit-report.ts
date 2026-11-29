// How a page reports a signed-in visit: a POST with no body to
// VISIT_REPORT_PATH, a route handler. The page sends it with fetch, outside
// the App Router's queue of actions and navigations, so the page hydrates
// while the report is in flight, however long the server takes.
//
// The route answers every report from this site's pages with OK and the
// outcome, even one it couldn't record: a session that lapsed, or storage
// that was unavailable, is an expected answer, not an error the browser
// would log. Only a report from another site is refused.
import { z } from "zod";

const VISIT_REPORT_PATH = "/api/visits";

// What the server made of a report: it added today's date, the date was
// known, or nothing was recorded and the next event may report again.
const VISIT_OUTCOME = z.enum(["added", "known", "unrecorded"]);
type VisitOutcome = z.infer<typeof VISIT_OUTCOME>;

const ANSWER = z.object({ outcome: VISIT_OUTCOME });

// The route's answer to a report with outcome.
function visitReportResponse(outcome: VisitOutcome): Response {
  return Response.json({ outcome });
}

// Reports a visit from the browser and answers its outcome. A failed
// request or an answer it can't read is unrecorded. Never throws.
async function reportVisit(): Promise<VisitOutcome> {
  const response = await fetch(VISIT_REPORT_PATH, { method: "POST" }).catch(
    () => undefined,
  );
  if (response === undefined || !response.ok) {
    return "unrecorded";
  }
  const raw: unknown = await response.json().catch(() => undefined);
  const answer = ANSWER.safeParse(raw);
  if (!answer.success) {
    return "unrecorded";
  }
  return answer.data.outcome;
}

export type { VisitOutcome };
export { reportVisit, VISIT_REPORT_PATH, visitReportResponse };
