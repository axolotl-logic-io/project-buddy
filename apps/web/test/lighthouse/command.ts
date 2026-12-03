import process from "node:process";
import { parseArgs } from "node:util";
import { scratchDirectory } from "../support/scratch-directory.mts";
import { lighthouseSubprocess } from "../support/subprocess-test-kit.mts";
import {
  ACTION,
  CATEGORY,
  defaultSampleCount,
  OPTIONS,
  PAGE,
  SIGNED_OUT_PAGE,
} from "./options.ts";

const { values } = parseArgs({
  options: {
    page: { type: "string" },
    action: { type: "string" },
    category: { type: "string" },
    profile: { type: "string" },
    samples: { type: "string" },
    compare: { type: "string" },
    help: { type: "boolean" },
  },
});

if (values.help === true) {
  process.stdout.write(
    `mise run //apps/web:lighthouse [OPTIONS]
${CATEGORY.options.map((category) => `mise run //apps/web:lighthouse:${category} [OPTIONS]`).join("\n")}

--category all|${CATEGORY.options.join("|")}  Select Lighthouse categories.
--page NAME  Select a page (${PAGE.options.join(", ")}).
             SEO only accepts ${SIGNED_OUT_PAGE.options.join(", ")}.
--action NAME  Measure a performance action (${ACTION.options.join(", ")}).
               Requires the performance category and excludes --page.
--profile phone|desktop  Select one device profile. Defaults to both.
--samples N  Samples per page or action and profile. Defaults to 1 for
             performance and 3 for every other run.
--compare DIR  Compare against the summary in an earlier run's directory.
`,
  );
} else {
  const options = OPTIONS.safeParse(values);
  if (!options.success) {
    process.stderr.write(`${options.error.message}\n`);
    process.exitCode = 1;
  } else if (
    options.data.action !== undefined &&
    (options.data.category !== "performance" || options.data.page !== undefined)
  ) {
    process.stderr.write(
      "--action requires lighthouse:performance and cannot be used with --page.\n",
    );
    process.exitCode = 1;
  } else if (
    options.data.category === "seo" &&
    options.data.page !== undefined &&
    !SIGNED_OUT_PAGE.safeParse(options.data.page).success
  ) {
    process.stderr.write(
      `Lighthouse SEO only runs on signed-out pages (${SIGNED_OUT_PAGE.options.join(", ")}). --page ${options.data.page} requires signing in.\n`,
    );
    process.exitCode = 1;
  } else {
    const directory = scratchDirectory("project-buddy-lighthouse");
    const run = lighthouseSubprocess.start(
      process.execPath,
      [
        "../../node_modules/@playwright/test/cli.js",
        "test",
        "--config=playwright.lighthouse.config.ts",
      ],
      {
        forwardOutput: true,
        env: {
          ...process.env,
          BUDDY_LIGHTHOUSE: JSON.stringify({
            ...options.data,
            directory,
            samples:
              options.data.samples ?? defaultSampleCount(options.data.category),
          }),
        },
      },
    );
    function interrupt(): void {
      run.stop("SIGINT");
    }
    process.on("SIGINT", interrupt);
    try {
      const { status } = await run.finished;
      process.exitCode = status ?? 1;
    } finally {
      process.off("SIGINT", interrupt);
      await run.close();
    }
  }
}
