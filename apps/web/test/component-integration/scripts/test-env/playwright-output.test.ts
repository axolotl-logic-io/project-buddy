import {
  copyFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { describe, expect, test } from "vitest";
import { suiteEnvironment } from "../../../../scripts/test-env/suite-environment.ts";
import {
  ensureScratchDirectory,
  scratchDirectory,
} from "../../../support/scratch-directory.mts";
import { subprocesses } from "../../../support/subprocess-test-kit.mts";

const PLAYWRIGHT = resolve("../../node_modules/@playwright/test/cli.js");
const SCRATCH_KIT = JSON.stringify(
  resolve("test/support/scratch-directory.mts"),
);
const SYSTEM_CONFIG = "playwright.config.ts";
const LIGHTHOUSE_CONFIG = "playwright.lighthouse.config.ts";
const LIGHTHOUSE_SITE = Symbol("lighthouse site");
const SITE_STARTUP = "scripts/test-env/start-system-server.sh";
const NEXT_STDOUT = "Site startup output";
const EXECUTABLE = 0o755;
const TEST_BUDGET = { name: "Playwright evidence", timeout: 45_000 };
const DIAGNOSTIC = "active-diagnostic.txt";
const SYSTEM_EMAIL = "active-system-email.json";
// Exits 1, or 2 if Playwright gave it an outbox an earlier run left.
const REFUSING_SERVER = 'test ! -e "$EMAIL_OUTBOX_DIR" || exit 2; exit 1';
// What start-system-server.sh prints on stderr when its build fails.
const SETUP_OUTPUT = [
  "The build failed: a compiler error.",
  "RERUN: mise run //apps/web:test:system",
  "TIME: built the site in 1s",
];

function fixtureConfig(config: string, server: RunOptions["server"]): string {
  let webServer = "undefined";
  if (server === LIGHTHOUSE_SITE) {
    webServer = `config.webServer.filter(({ command }) =>
      command.startsWith(${JSON.stringify(`bash ${SITE_STARTUP}`)}))`;
  } else if (server !== undefined) {
    webServer = `{
      ...config.webServer.find(({ command }) =>
        command.startsWith(${JSON.stringify(`bash ${SITE_STARTUP}`)})),
      command: ${JSON.stringify(server)},
      wait: { stdout: /server ready/u },
    }`;
  }
  return `
    const { resolve } = require("node:path");
    const { default: config } = require(${JSON.stringify(resolve(config))});
    module.exports = {
      ...config,
      testDir: ".",
      testMatch: ["**/probe.spec.cjs", "**/probe.spec.ts"],
      // The run's output is the same in every browser, so the probes run
      // once, in Chromium, rather than again in Firefox (#1466).
      projects: config.projects?.filter(({ name }) => name === "chromium"),
      workers: 1,
      reporter: config.reporter.map(([name, ...options]) => [
        name.startsWith("./") ? resolve(${JSON.stringify(resolve("."))}, name) : name,
        ...options,
      ]),
      webServer: ${webServer},
    };
  `;
}

interface RunOptions {
  // A fixture command or the Lighthouse configuration's site web server.
  readonly server?: string | typeof LIGHTHOUSE_SITE;
  readonly ci?: boolean;
  readonly useCaseLane?: "system";
}

async function runPlaywright(
  root: string,
  config: string,
  { server, ci = true, useCaseLane }: RunOptions = {},
): Promise<{ status: number | null; output: string }> {
  // Keep Playwright's default output paths at the fixture's package root.
  writeFileSync(join(root, "package.json"), "{}");
  writeFileSync(
    join(root, "playwright.config.cjs"),
    fixtureConfig(config, server),
  );
  const lighthouseDirectory = join(root, `lighthouse-${crypto.randomUUID()}`);
  ensureScratchDirectory(lighthouseDirectory);
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: "test",
    BUDDY_LIGHTHOUSE: JSON.stringify({
      samples: 1,
      directory: lighthouseDirectory,
    }),
  };
  if (ci === true) {
    Object.assign(env, { CI: "1" });
  }
  if (server === LIGHTHOUSE_SITE) {
    Object.assign(env, { PATH: `${join(root, "bin")}:/usr/bin:/bin` });
  }
  const invocation: string[] = [];
  if (useCaseLane !== undefined) {
    invocation.push(`PB_USE_CASE_LANE=${useCaseLane}`);
  }
  invocation.push(process.execPath, PLAYWRIGHT, "test");
  const result = await subprocesses().run("env", invocation, {
    cwd: root,
    allowFailure: true,
    env,
  });
  return { status: result.status, output: result.stdout + result.stderr };
}

async function lighthouseCheckout(root: string): Promise<string> {
  ensureScratchDirectory(join(root, dirname(SITE_STARTUP)));
  copyFileSync(resolve(SITE_STARTUP), join(root, SITE_STARTUP));
  writeFileSync(
    join(root, ".gitignore"),
    [
      "/.next/",
      "/lighthouse-*/",
      "/bin/",
      "/package.json",
      "/playwright-runs/",
      "/playwright.config.cjs",
      "/probe.spec.cjs",
      "",
    ].join("\n"),
  );
  async function git(args: string[]): Promise<string> {
    return (await subprocesses().run("git", args, { cwd: root })).stdout.trim();
  }
  await git(["init", "--quiet"]);
  await git(["add", ".gitignore", SITE_STARTUP]);
  await git([
    "-c",
    "user.name=Buddy Test",
    "-c",
    "user.email=buddy@example.test",
    "-c",
    "core.hooksPath=/dev/null",
    "commit",
    "--no-gpg-sign",
    "--quiet",
    "-m",
    "Site startup script",
  ]);
  const commit = await git(["rev-parse", "HEAD"]);

  ensureScratchDirectory(join(root, ".next"));
  writeFileSync(join(root, ".next", "BUILD_ID"), "lighthouse-build\n");
  writeFileSync(join(root, ".next", "lighthouse-commit"), `${commit}\n`);
  ensureScratchDirectory(join(root, "bin"));
  writeFileSync(
    join(root, "bin", "node"),
    `#!/usr/bin/env bash
if [[ "$1" == scripts/db/reset.ts && "$2" == system ]]; then
  exit 0
fi
[[ "$1" == scripts/test-env/serve-system.ts ]] || exit 2
printf '%s\\n' '${NEXT_STDOUT}'
printf 'System test site BUDDY_SYSTEM_TEST_ORIGIN=https://localhost:12345 NODE_EXTRA_CA_CERTS=probe-cert.pem\\n'
read -r
`,
    { mode: EXECUTABLE },
  );
  writeFileSync(
    join(root, "bin", "next"),
    `#!/usr/bin/env bash
if [[ "$1" == build ]]; then
  printf 'Unexpected Lighthouse build\\n' >&2
  exit 17
fi
`,
    { mode: EXECUTABLE },
  );
  writeFileSync(
    join(root, "probe.spec.cjs"),
    `const { test, expect } = require("@playwright/test");
    test("lighthouse receives the listening address", ({ baseURL }) => {
      expect(baseURL).toBe("https://localhost:12345");
      expect(process.env.NODE_EXTRA_CA_CERTS).toBe("probe-cert.pem");
    });`,
  );
  return commit;
}

function serverOutboxMessage(root: string): string {
  const { EMAIL_OUTBOX_DIR: directory } = suiteEnvironment("server");
  const path = join(root, directory, "active-server-email.json");
  ensureScratchDirectory(dirname(path));
  writeFileSync(path, JSON.stringify({ subject: "An active run's email" }));
  return path;
}

describe("playwright output", () => {
  test("a new server test run has an empty outbox and preserves the earlier run's mail", () => {
    const root = scratchDirectory("playwright");
    try {
      const active = serverOutboxMessage(root);
      const { EMAIL_OUTBOX_DIR: next } = suiteEnvironment("server");

      expect(existsSync(join(root, next))).toBe(false);
      expect(existsSync(active)).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test.each([
    [SYSTEM_CONFIG, SYSTEM_CONFIG],
    [SYSTEM_CONFIG, LIGHTHOUSE_CONFIG],
    [LIGHTHOUSE_CONFIG, SYSTEM_CONFIG],
    [LIGHTHOUSE_CONFIG, LIGHTHOUSE_CONFIG],
  ])(
    "diagnostics from %s and both suite outboxes survive refused startup of %s",
    { timeout: TEST_BUDGET.timeout },
    async (activeConfig, refusedConfig) => {
      const root = scratchDirectory("playwright", { inCheckout: true });
      try {
        writeFileSync(
          join(root, "probe.spec.cjs"),
          `
        const { test } = require("@playwright/test");
        const { writeFileSync } = require("node:fs");
        const { join } = require("node:path");
        test("produce a diagnostic", async ({}, info) => {
          const path = info.outputPath(${JSON.stringify(DIAGNOSTIC)});
          writeFileSync(path, "active run");
          await info.attach("diagnostic", { path });
          const { EMAIL_OUTBOX_DIR: outbox } = process.env;
          const { ensureScratchDirectory } = await import(${SCRATCH_KIT});
          ensureScratchDirectory(outbox);
          writeFileSync(join(outbox, ${JSON.stringify(SYSTEM_EMAIL)}), "{}");
        });
      `,
        );

        const first = await runPlaywright(root, activeConfig);

        expect(first.status, first.output).toBe(0);

        const files = readdirSync(root, { recursive: true, encoding: "utf8" });
        const results = files.filter((path) => basename(path) === DIAGNOSTIC);
        const reports = files.filter((path) =>
          ["index.html", "summary.json"].includes(basename(path)),
        );
        const emails = files.filter((path) => basename(path) === SYSTEM_EMAIL);

        expect(results).toHaveLength(1);
        expect(reports).toHaveLength(1);
        expect(emails).toHaveLength(1);

        const [result = "", report = "", email = ""] = [
          ...results,
          ...reports,
          ...emails,
        ];
        const reportRunDirectory = dirname(dirname(report));
        const reportSharesRunDirectory = relative(
          reportRunDirectory,
          result,
        ).startsWith(`results${sep}`);

        expect(reportSharesRunDirectory).toBe(activeConfig === SYSTEM_CONFIG);

        const active = [
          join(root, result),
          join(root, report),
          join(root, email),
          serverOutboxMessage(root),
        ].map((path) => ({ path, content: readFileSync(path, "utf8") }));

        const second = await runPlaywright(root, refusedConfig, {
          server: REFUSING_SERVER,
        });

        expect(second.status, second.output).toBe(1);
        expect(second.output).toContain(
          "Process from config.webServer was not able to start. Exit code: 1",
        );

        const changed = active
          .filter(
            ({ path, content }) =>
              !existsSync(path) || readFileSync(path, "utf8") !== content,
          )
          .map(({ path }) => path);

        expect(changed).toStrictEqual([]);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
  );

  test.each([
    { run: "CI", ci: true },
    { run: "local", ci: false },
  ])(
    "a $run Lighthouse run prints the Lighthouse build reuse line once",
    { timeout: TEST_BUDGET.timeout },
    async ({ ci }) => {
      const root = scratchDirectory("playwright", { inCheckout: true });
      try {
        const commit = await lighthouseCheckout(root);
        const { status, output } = await runPlaywright(
          root,
          LIGHTHOUSE_CONFIG,
          {
            server: LIGHTHOUSE_SITE,
            ci,
          },
        );

        expect(status, output).toBe(0);

        const reuse = `Using the Lighthouse build of ${commit}`;

        expect(
          output.split("\n").filter((line) => line.includes(reuse)),
          output,
        ).toStrictEqual([`[WebServer] ${reuse}`]);
        expect(
          output.split("\n").filter((line) => line.includes(NEXT_STDOUT)),
        ).toStrictEqual([`[WebServer] ${NEXT_STDOUT}`]);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
  );

  // Playwright gives reporters the web servers' stderr without a test, which
  // CI's github and html reporters drop (scripts/test-env/playwright-server-output.ts).
  test.each([
    { run: "CI", ci: true, exit: 1 },
    { run: "CI", ci: true, exit: 0 },
    { run: "local", ci: false, exit: 1 },
    { run: "local", ci: false, exit: 0 },
  ])(
    "a $run system test run prints the site's setup output once when it exits with $exit",
    { timeout: TEST_BUDGET.timeout },
    async ({ ci, exit }) => {
      const root = scratchDirectory("playwright", { inCheckout: true });
      try {
        writeFileSync(
          join(root, "probe.spec.cjs"),
          `require("@playwright/test").test("never runs", () => {});`,
        );
        const lines = SETUP_OUTPUT.map((line) => `'${line}'`).join(" ");
        const { status, output } = await runPlaywright(root, SYSTEM_CONFIG, {
          server: `printf '%s\\n' '${NEXT_STDOUT}'; printf '%s\\n' ${lines} >&2; exit ${exit}`,
          ci,
        });

        expect(status, output).toBe(1);

        const printed = output.split("\n");
        for (const line of [NEXT_STDOUT, ...SETUP_OUTPUT]) {
          const copies = printed.filter(
            (text) => text === `[WebServer] ${line}`,
          );

          expect(copies, output).toHaveLength(1);
        }
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
  );

  test("a failed built-site run reports a rerun command for each suite", {
    timeout: TEST_BUDGET.timeout,
  }, async () => {
    const root = scratchDirectory("rerun-probe", { inCheckout: true });
    try {
      for (const suite of ["system", "acceptance"]) {
        const directory = join(root, "test", suite);
        ensureScratchDirectory(directory);
        writeFileSync(
          join(directory, "probe.spec.ts"),
          `import { test, expect } from "@playwright/test"; test("fails", () => expect(0).toBe(1));`,
        );
      }
      const { status, output } = await runPlaywright(root, SYSTEM_CONFIG, {
        ci: false,
      });

      expect(status, output).toBe(1);
      expect(output).toContain(
        "RERUN: mise run //apps/web:test:system '--project=chromium' 'test/system/probe\\.spec\\.ts:1'",
      );
      expect(output).toContain(
        "RERUN: mise run //apps/web:test:acceptance '--project=chromium' 'test/acceptance/probe\\.spec\\.ts:1'",
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("only product specs need a use-case title in the Playwright run", {
    timeout: TEST_BUDGET.timeout,
  }, async () => {
    const root = scratchDirectory("evidence-probe", { inCheckout: true });
    try {
      for (const directory of [
        "test/system",
        "test/component-integration/stable",
      ]) {
        const path = join(root, directory);
        ensureScratchDirectory(path);
        writeFileSync(
          join(path, "probe.spec.ts"),
          `import { test } from "@playwright/test"; test("passes", () => {});`,
        );
      }
      const { status, output } = await runPlaywright(root, SYSTEM_CONFIG, {
        ci: false,
        useCaseLane: "system",
      });

      expect(status, output).toBe(1);
      expect(output).toContain("2 passed");
      expect(output).toContain(
        "test/system/probe.spec.ts:1: system test needs a use-case title",
      );
      expect(output).not.toContain(
        "test/component-integration/stable/probe.spec.ts:1: system test needs a use-case title",
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
