// `mise run ops:query <environment> "<sql>"`: runs one SQL statement against
// that environment's database, from the file `mise run ops:env` pulled, inside
// a read-only transaction that is always rolled back, with a 15 s statement
// timeout. Prints the rows as JSON. The connection string is never printed.
//
// The statement goes as a named prepared statement, so Postgres refuses a
// string of several: `COMMIT; DELETE ...` would otherwise end the read-only
// transaction and write. One statement can't leave the transaction and then
// write, so Postgres refuses every write. It can still call functions that
// don't write, such as pg_terminate_backend, so only run statements you read.

import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { parseEnv } from "node:util";
import { openPool } from "../../apps/web/src/db/client.ts";
import { processSetting } from "../node-environment.ts";

// A variable's value, or undefined when it's unset or empty. A pulled sensitive
// variable can come back as an empty string.
function nonempty(value: string | undefined): string | undefined {
  if (value === "") {
    return undefined;
  }
  return value;
}

const ENVIRONMENTS: readonly string[] = [
  "production",
  "preview",
  "development",
];
const USAGE =
  'Usage: mise run ops:query production|preview|development "<sql>"';

async function query(args: readonly string[]): Promise<void> {
  const [environment, sql] = args;
  if (
    environment === undefined ||
    !ENVIRONMENTS.includes(environment) ||
    sql === undefined ||
    sql.trim() === ""
  ) {
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }

  // The same directory as scripts/ops/project.sh's OPS_ENV_DIR.
  const dir: string =
    nonempty(processSetting("projectBuddyOpsDir")) ??
    join(homedir(), ".config/project-buddy");
  const file: string = join(dir, `${environment}.env`);
  let variables: NodeJS.Dict<string>;
  try {
    variables = parseEnv(await readFile(file, "utf8"));
  } catch {
    console.error(`No ${file}. Run \`mise run ops:env ${environment}\` first.`);
    process.exitCode = 1;
    return;
  }
  const { DATABASE_URL_UNPOOLED, DATABASE_URL } = variables;
  const connectionString: string =
    nonempty(DATABASE_URL_UNPOOLED) ?? nonempty(DATABASE_URL) ?? "";
  if (connectionString === "") {
    console.error(`${file} has no DATABASE_URL.`);
    process.exitCode = 1;
    return;
  }

  const pool = openPool(connectionString);
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN READ ONLY");
      await client.query("SET LOCAL statement_timeout = '15s'");
      const result = await client.query({ name: "ops-query", text: sql });
      console.log(JSON.stringify(result.rows, null, 2));
    } finally {
      await client.query("ROLLBACK").catch(() => undefined);
      client.release();
    }
  } finally {
    await pool.end();
  }
}

await query(process.argv.slice(2));
