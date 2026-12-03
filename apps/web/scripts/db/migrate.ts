// `mise run //apps/web:db:migrate`: makes this branch's development database
// if it's missing, and gives it this checkout's migrations. Drizzle's
// migrator applies only migrations newer than the last one applied, so it
// can't repair a history that differs from the checkout, such as one with a
// migration renumbered or edited after a rebase. Then the database is
// dropped and migrated afresh. Its data is lost; that is the price of a
// database that matches the code. `dev` and `sign-in-link` run this first.
import process from "node:process";
import { type LocalDatabase, localDatabase } from "./database-names.ts";
import {
  databaseExists,
  migrateDatabase,
  resetDatabase,
  WrongServerError,
} from "./local-databases.ts";
import { migrationState } from "./migrations.ts";

// Brings the database to the checkout's migrations, and says whether that
// took a reset.
async function prepareDatabase(database: LocalDatabase): Promise<boolean> {
  if (!(await databaseExists(database))) {
    await resetDatabase(database);
    return false;
  }
  const state = await migrationState(database.url);
  if (state === "current") {
    return false;
  }
  if (state === "diverged") {
    await resetDatabase(database);
    return true;
  }
  await migrateDatabase(database);
  if ((await migrationState(database.url)) !== "current") {
    await resetDatabase(database);
    return true;
  }
  return false;
}

if (import.meta.main) {
  try {
    const database = localDatabase("dev");
    if (await prepareDatabase(database)) {
      console.log(
        `Reset ${database.name}: its migrations differed from this checkout's, so its data is gone.`,
      );
    } else {
      console.log(`${database.name} has this checkout's migrations.`);
    }
  } catch (error) {
    if (error instanceof WrongServerError) {
      console.error(error.message);
    } else {
      // The error may hold connection details, so it isn't printed.
      console.error(
        "The development database is unavailable or its migrations failed: run mise run doctor, and check Docker.",
      );
    }
    process.exitCode = 1;
  }
}

export { prepareDatabase };
