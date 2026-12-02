import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { subprocesses } from "../../../support/subprocess-test-kit.mts";

const REPOSITORY = fileURLToPath(new URL("../../../../../..", import.meta.url));
const PLAYWRIGHT_CONFIGS = [
  "apps/web/playwright.audit.config.ts",
  "apps/web/playwright.config.ts",
];

test("only the Playwright configs may accept the self-signed certificate", async ({
  signal,
  task,
}) => {
  // Spell the option in pieces so this guard cannot match its own source.
  const option = ["ignore", "HTTPS", "Errors"].join("");
  const matches = await subprocesses(task.timeout).run(
    "git",
    ["grep", "--untracked", "-I", "-l", "-z", "-F", option],
    { cwd: REPOSITORY, signal },
  );
  const paths = matches.stdout.split("\0").filter(Boolean).sort();
  expect(paths).toEqual(PLAYWRIGHT_CONFIGS);
});
