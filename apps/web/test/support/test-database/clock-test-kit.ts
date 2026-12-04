import { type Database, getDb } from "@/db/client.ts";
import { databaseNow } from "@/db/database-clock.ts";

const MS_PER_DAY = 86_400_000;

// An instant relative to PostgreSQL's clock, for rows the site reads against
// that clock. Use the same instant to derive related rows and assertions.
async function testDatabaseTime(
  daysFromNow = 0,
  db: Pick<Database, "execute"> = getDb(),
): Promise<Date> {
  const now = await databaseNow(db);
  return new Date(now.getTime() + daysFromNow * MS_PER_DAY);
}

const NOON = 12;
const HOURS_PER_DAY = 24;
// The Etc zones run from 12 hours behind UTC to 14 ahead.
const MOST_BEHIND = -12;
const MOST_AHEAD = 14;

// The fixed-offset zone where the hour is about hour now: Etc/GMT-N is N
// hours ahead of UTC.
function zoneAt(now: Date, hour: number): string {
  let ahead = (hour - now.getUTCHours()) % HOURS_PER_DAY;
  if (ahead < MOST_BEHIND) {
    ahead += HOURS_PER_DAY;
  }
  if (ahead > MOST_AHEAD) {
    ahead -= HOURS_PER_DAY;
  }
  if (ahead > 0) {
    return `Etc/GMT-${String(ahead)}`;
  }
  if (ahead < 0) {
    return `Etc/GMT+${String(-ahead)}`;
  }
  return "Etc/GMT";
}

// The zone where it is about noon now.
function noonZone(now: Date): string {
  return zoneAt(now, NOON);
}

export { NOON, noonZone, testDatabaseTime, zoneAt };
