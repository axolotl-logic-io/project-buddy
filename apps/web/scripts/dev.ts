// `mise run dev`: serves the site with Next's development server on this
// branch's own development database, which the task migrates first. Any
// arguments go to `next dev`.
import { spawn } from "node:child_process";
import process from "node:process";
import { localDatabase } from "./db/database-names.ts";
import { devPort } from "./development/dev-address.ts";

// Pass the port explicitly so Next fails on a collision and the sign-in
// command can't point to another server after Next silently changes ports.
const server = spawn(
  "next",
  ["dev", "--port", devPort(), ...process.argv.slice(2)],
  {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: localDatabase("dev").url },
  },
);
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => server.kill(signal));
}
server.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
