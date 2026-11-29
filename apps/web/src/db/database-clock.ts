// The database's clock, which writes the times the app saves, such as when
// an event was gained. A cached read that depends on the date is rendered
// ahead of the request, as part of the App Shell, where Next forbids
// reading the clock, so it reads the database's and passes that instant to
// the code that takes one.
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";

// The database's answer to what time it is.
const DATABASE_TIME = z.object({
  rows: z.tuple([z.object({ now: z.coerce.date() })]),
});

// What time it is by the database's clock.
async function databaseNow(): Promise<Date> {
  const result = await withAppErrors("databaseNow", () =>
    getDb().execute(sql`select now() as "now"`),
  );
  const [{ now }] = DATABASE_TIME.parse(result).rows;
  return now;
}

export { databaseNow };
