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

// What the server made of a report: it added today's UTC date, which it
// names, the date was known, or nothing was recorded and the next event may
// report again.
const VISIT_ANSWER = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("added"), day: z.iso.date() }),
  z.object({ outcome: z.enum(["known", "unrecorded"]) }),
]);
type VisitAnswer = z.infer<typeof VISIT_ANSWER>;

const UNRECORDED: VisitAnswer = { outcome: "unrecorded" };

// The route's answer to a report.
function visitReportResponse(answer: VisitAnswer): Response {
  return Response.json(answer);
}

// Reports a visit from the browser and answers what the server made of it.
// A failed request or an answer it can't read is unrecorded. Never throws.
async function reportVisit(): Promise<VisitAnswer> {
  const response = await fetch(VISIT_REPORT_PATH, { method: "POST" }).catch(
    () => undefined,
  );
  if (response === undefined || !response.ok) {
    return UNRECORDED;
  }
  const raw: unknown = await response.json().catch(() => undefined);
  return VISIT_ANSWER.safeParse(raw).data ?? UNRECORDED;
}

export type { VisitAnswer };
export { reportVisit, VISIT_REPORT_PATH, visitReportResponse };
