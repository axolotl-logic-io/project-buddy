// `mise run dev`: serves the site with Next's development server on this
// branch's own development database, which the task migrates first. Any
// arguments go to `next dev`.

import { spawn } from "node:child_process";
import process from "node:process";
import { inheritedEnvironment } from "../../../scripts/node-environment.ts";
import { localDatabase } from "./db/database-names.ts";
import { devPort } from "./development/dev-address.ts";

// Pass the port explicitly so Next fails on a collision and the sign-in
// command can't point to another server after Next silently changes ports.
const lifetime = new AbortController();
const server = spawn(
  "next",
  ["dev", "--port", devPort(), ...process.argv.slice(2)],
  {
    stdio: "inherit",
    signal: lifetime.signal,
    env: { ...inheritedEnvironment(), DATABASE_URL: localDatabase("dev").url },
  },
);
function interrupt(): void {
  server.kill("SIGINT");
}

function terminate(): void {
  lifetime.abort();
}

process.once("SIGINT", interrupt);
process.once("SIGTERM", terminate);
server.once("error", (error): void => {
  if (!lifetime.signal.aborted) {
    process.stderr.write(`Could not start Next.js: ${error.message}\n`);
  }
});
server.once("close", (code): void => {
  process.off("SIGINT", interrupt);
  process.off("SIGTERM", terminate);
  process.exitCode = code ?? 1;
});
