import { count, eq, max, min, sql } from "drizzle-orm";
import { signedInDayOwnedBy } from "@/accounts/owner-scope.ts";
import { getDb } from "@/db/client.ts";
import { expireReads, keepRead } from "@/db/read-cache.ts";
import { signedInDays } from "@/db/tables/signed-in-days.ts";
import { users } from "@/db/tables/users.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import type { UserId } from "@/ids.ts";

// An account's distinct signed-in dates: how many, the first and the latest.
interface SignedInDays {
  readonly total: number;
  readonly trackedSince: string | null;
  readonly lastDay: string | null;
}

// The UTC date a visit at now counts on, as YYYY-MM-DD.
function signedInDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}

// Records only owner's server-dated visit. The unique account/date index makes
// simultaneous reports, including from other devices, idempotent. Answers
// whether this report added a date. A deleted account adds none. Time is
// supplied by the authenticated boundary, never by the browser.
async function recordSignedInDay(owner: UserId, now: Date): Promise<boolean> {
  const added = await withAppErrors("record signed-in day", async () => {
    const db = getDb();
    const rows = await db
      .insert(signedInDays)
      .select(
        db
          .select({
            userId: users.id,
            visitedOn: sql<string>`${signedInDate(now)}::date`.as("visited_on"),
          })
          .from(users)
          .where(eq(users.id, owner))
          // Keep the account from being deleted between the select and insert.
          .for("key share"),
      )
      .onConflictDoNothing({
        target: [signedInDays.userId, signedInDays.visitedOn],
      })
      .returning({ visitedOn: signedInDays.visitedOn });
    return rows.length > 0;
  });
  if (added) {
    expireReads({ accounts: [owner] });
  }
  return added;
}

// Reads owner's total, first tracked date and latest date without recording
// a visit.
async function readSignedInDays(owner: UserId): Promise<SignedInDays> {
  "use cache";
  keepRead(owner, []);
  return await withAppErrors("read signed-in days", async () => {
    const [row] = await getDb()
      .select({
        total: count(),
        trackedSince: min(signedInDays.visitedOn),
        lastDay: max(signedInDays.visitedOn),
      })
      .from(signedInDays)
      .where(signedInDayOwnedBy(owner));
    return row ?? { total: 0, trackedSince: null, lastDay: null };
  });
}

export type { SignedInDays };
export { readSignedInDays, recordSignedInDay, signedInDate };
