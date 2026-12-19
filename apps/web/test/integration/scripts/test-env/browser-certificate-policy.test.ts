import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { subprocesses } from "../../../support/subprocess-test-kit.mts";

const REPOSITORY = fileURLToPath(new URL("../../../../../..", import.meta.url));
// Spell the options in pieces so the guard cannot match its own source.
const PLAYWRIGHT_EXCEPTION = ["ignore", "HTTPS", "Errors"].join("");
const CHROMIUM_EXCEPTION = ["--ignore", "certificate", "errors"].join("-");

describe("browser certificate policy", () => {
  test.for([
    {
      browser: "WebKit and Firefox",
      option: PLAYWRIGHT_EXCEPTION,
      locations: ["apps/web/playwright.config.ts"],
    },
    {
      browser: "Chromium",
      option: CHROMIUM_EXCEPTION,
      locations: ["apps/web/scripts/test-env/chromium-certificate.ts"],
    },
  ])(
    "$browser certificate options stay in their shared test setup",
    async ({ option, locations }, { signal }) => {
      const matches = await subprocesses().run(
        "git",
        ["grep", "--untracked", "-I", "-l", "-z", "-F", "-e", option],
        { cwd: REPOSITORY, signal },
      );
      const paths = matches.stdout.split("\0").filter(Boolean).sort();

      expect(paths).toStrictEqual(locations);
    },
  );
});
