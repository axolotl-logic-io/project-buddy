// The smoke test command of the release and integration workflows:
// `mise run release:smoke -- <base url>`. A protected preview needs
// VERCEL_AUTOMATION_BYPASS_SECRET in the environment. Prints each failed check and
// exits with status 1 if any failed. As the command's entry point, it is the
// one place here that prints to the terminal.
import { argv, exit } from "node:process";
import { readVercelBypassSecretIfSet } from "../../src/env.ts";
import { smokeChecks, withProtectionBypass } from "./smoke-checks.ts";

const [, , baseUrl, mode]: readonly (string | undefined)[] = argv;
if (baseUrl === undefined) {
  console.error("Usage: mise run release:smoke -- <base url> [--release]");
  exit(2);
}

const failures: string[] = await smokeChecks(
  baseUrl,
  withProtectionBypass(
    fetch,
    readVercelBypassSecretIfSet(),
    mode === "--release",
  ),
);
for (const failure of failures) {
  console.error(`Smoke check failed: ${failure}`);
}
if (failures.length > 0) {
  exit(1);
}
console.log(`Every smoke check passed against ${baseUrl}.`);
// Exit once the result is printed, rather than when the event loop
// empties: a connection the site keeps open must not hold the workflow
// until its job times out.
exit(0);
