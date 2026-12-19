// `mise run ops:query` must only read. Each test runs the real command,
// scripts/ops/query.ts, in its own Node process against a scratch database of
// this test's own, named by a pulled-style env file in a temporary directory.

import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { openPool } from "@/server/infrastructure/db/client.ts";
import { scratchDatabase } from "../../../../scripts/db/database-names.ts";
import {
  dropDatabase,
  resetDatabase,
} from "../../../../scripts/db/local-databases.ts";
import { scratchDirectory } from "../../../support/scratch-directory.mts";
import { subprocesses } from "../../../support/subprocess-test-kit.mts";

const QUERY = fileURLToPath(
  new URL("../../../../../../scripts/ops/query.ts", import.meta.url),
);
// The setting scripts/ops/query.ts reads its env file's directory from.
const OPS_DIR_SETTING = "DRUDGERY_DOWNFALL_OPS_DIR";
const database = scratchDatabase("ops_query");
let opsDir: string | undefined;

// One run of the command, as `mise run ops:query production "<sql>"`.
interface Run {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

async function runQuery(sql: string): Promise<Run> {
  if (opsDir === undefined) {
    throw new Error("The ops query fixture has no environment directory");
  }
  const run = await subprocesses().run(
    process.execPath,
    [QUERY, "production", sql],
    {
      allowFailure: true,
      env: { ...process.env, [OPS_DIR_SETTING]: opsDir },
    },
  );
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

async function noteCount(): Promise<number> {
  const pool = openPool(database.url);
  try {
    const {
      rows: [count],
    } = await pool.query<{ readonly n: number }>(
      "select count(*)::int as n from ops_notes",
    );
    if (count === undefined) {
      throw new Error("The count query returned no row");
    }
    return count.n;
  } finally {
    await pool.end();
  }
}

describe("ops query", () => {
  beforeAll(async () => {
    await dropDatabase(database);
    await resetDatabase(database);
    const pool = openPool(database.url);
    try {
      await pool.query("create table ops_notes (body text)");
      await pool.query("insert into ops_notes values ('kept')");
    } finally {
      await pool.end();
    }
    opsDir = scratchDirectory("pb-ops-query");
    await writeFile(
      join(opsDir, "production.env"),
      `DATABASE_URL_UNPOOLED=${database.url}\n`,
      { mode: 0o600 },
    );
  });

  afterAll(async () => {
    if (opsDir !== undefined) {
      await rm(opsDir, { recursive: true, force: true });
    }
    await dropDatabase(database);
  });

  test("prints the rows of one statement as JSON", async () => {
    const run = await runQuery("select body from ops_notes");

    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);
    expect(JSON.parse(run.stdout)).toStrictEqual([{ body: "kept" }]);
  });

  test.each([
    ["a write", "delete from ops_notes"],
    ["a commit, then a write", "commit; delete from ops_notes"],
    [
      "a read-write transaction",
      "set transaction read write; delete from ops_notes; commit",
    ],
  ])("refuses %s and changes nothing", async (_name, sql) => {
    const run = await runQuery(sql);

    expect(run.status).not.toBe(0);
    await expect(noteCount()).resolves.toBe(1);
  });

  test("refuses a string of several statements, such as one lifting the timeout", async () => {
    const run = await runQuery("set statement_timeout = 0; select 1");

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain("cannot insert multiple commands");
  });
});
