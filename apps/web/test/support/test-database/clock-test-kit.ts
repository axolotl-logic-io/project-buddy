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

export { testDatabaseTime };
