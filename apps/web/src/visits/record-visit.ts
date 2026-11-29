import { currentUser } from "@/auth/current-user.ts";
import { AppError } from "@/errors/app-error.ts";
import {
  recordSignedInDay,
  signedInDate,
} from "@/visits/signed-in-days-store.ts";
import type { VisitAnswer } from "@/visits/visit-report.ts";

// Records the request's signed-in visit, for the visit report route only,
// never for account reads, rendering, prefetch or polling. Takes neither an
// account nor a date from the client. A session that expired or was revoked
// since rendering, or storage that is unavailable, records nothing. A date
// it adds is answered, so the page can count it.
async function recordVisit(): Promise<VisitAnswer> {
  try {
    const user = await currentUser();
    if (user === undefined) {
      return { outcome: "unrecorded" };
    }
    const now = new Date();
    if (await recordSignedInDay(user.id, now)) {
      return { outcome: "added", day: signedInDate(now) };
    }
    return { outcome: "known" };
  } catch (error) {
    if (error instanceof AppError) {
      return { outcome: "unrecorded" };
    }
    throw error;
  }
}

export { recordVisit };
