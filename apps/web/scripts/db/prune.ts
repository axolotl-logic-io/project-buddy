// `mise run db:prune`: drops the local databases whose owner is gone: a
// repository that no longer exists, a branch deleted from its repository, or
// the worktree of a detached HEAD. Databases of other clones on this
// machine count too, since each records its owner. A server that isn't
// running is skipped; the test server keeps nothing once it stops anyway.
import { stat } from "node:fs/promises";
import { GIT_METADATA_BUDGET } from "../../../../scripts/subprocess-budgets.ts";
import { subprocesses } from "../../test/support/subprocess-test-kit.mts";
import {
  type DatabaseOwner,
  type DatabaseRole,
  localDatabase,
} from "./database-names.ts";
import {
  dropDatabase,
  serverDatabases,
  WrongServerError,
} from "./local-databases.ts";

// One role on each Compose server.
const SERVERS: readonly { role: DatabaseRole; label: string }[] = [
  { role: "dev", label: "development" },
  { role: "server", label: "test" },
];

// Only a missing path proves deletion. Permission errors leave data alone.
async function pathIsGone(path: string): Promise<boolean> {
  try {
    await stat(path);
    return false;
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "ENOENT";
  }
}

// Whether the database's owner is gone. A database that recorded no owner
// is kept: this checkout can't tell whose it is.
async function isGone(owner: DatabaseOwner | undefined): Promise<boolean> {
  if (owner === undefined) {
    return false;
  }
  if (await pathIsGone(owner.repository)) {
    return true;
  }
  if (owner.branch === null) {
    return await pathIsGone(owner.worktree);
  }
  const ref = `refs/heads/${owner.branch}`;
  const subprocess = subprocesses(GIT_METADATA_BUDGET);
  const result = await subprocess
    .run(
      "git",
      [
        `--git-dir=${owner.repository}`,
        "for-each-ref",
        "--format=%(refname)",
        ref,
      ],
      { allowFailure: true },
    )
    .catch(() => undefined);
  return (
    result?.status === 0 &&
    result.stderr === "" &&
    !result.stdout.split("\n").includes(ref)
  );
}

// What pruning the server that role's database is on did, in lines to print.
async function pruneServer(
  role: DatabaseRole,
  label: string,
): Promise<string[]> {
  let databases: Awaited<ReturnType<typeof serverDatabases>>;
  try {
    databases = await serverDatabases(localDatabase(role));
  } catch (error) {
    if (error instanceof WrongServerError) {
      return [`Skipped the ${label} server. ${error.message}`];
    }
    return [`Skipped the ${label} server: it isn't running.`];
  }
  const ownersGone = await Promise.all(
    databases.map(({ owner }) => isGone(owner)),
  );
  const gone = databases.filter((_, index) => ownersGone[index] === true);
  await Promise.all(gone.map(dropDatabase));
  return [
    ...gone.map(({ name }) => `Dropped ${name}.`),
    `The ${label} server keeps ${databases.length - gone.length} of its ${databases.length} branch databases.`,
  ];
}

if (import.meta.main) {
  const reports: string[][] = await Promise.all(
    SERVERS.map(({ role, label }) => pruneServer(role, label)),
  );
  console.log(reports.flat().join("\n"));
}

export { isGone };
