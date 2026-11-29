import { currentUser } from "@/auth/current-user.ts";
import { AppError } from "@/errors/app-error.ts";
import { recordSignedInDay } from "@/visits/signed-in-days-store.ts";
import type { VisitOutcome } from "@/visits/visit-report.ts";

// Records the request's signed-in visit, for the visit report route only,
// never for account reads, rendering, prefetch or polling. Takes neither an
// account nor a date from the client. A session that expired or was revoked
// since rendering, or storage that is unavailable, records nothing.
async function recordVisit(): Promise<VisitOutcome> {
  try {
    const user = await currentUser();
    if (user === undefined) {
      return "unrecorded";
    }
    if (await recordSignedInDay(user.id, new Date())) {
      return "added";
    }
    return "known";
  } catch (error) {
    if (error instanceof AppError) {
      return "unrecorded";
    }
    throw error;
  }
}

export { recordVisit };
