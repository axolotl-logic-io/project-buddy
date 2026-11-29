import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { expect, test } from "vitest";
import { suiteEnvironment } from "../../../../scripts/test-env/suite-environment.ts";

const PLAYWRIGHT = resolve("../../node_modules/@playwright/test/cli.js");
const SYSTEM_CONFIG = "playwright.config.ts";
const AUDIT_CONFIG = "playwright.audit.config.ts";
const RUN_TIMEOUT_MS = 20_000;
const TEST_TIMEOUT_MS = 45_000;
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

function fixtureConfig(config: string, server: string | undefined): string {
  let webServer = "undefined";
  if (server !== undefined) {
    webServer = `{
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
      testMatch: "**/probe.spec.cjs",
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
  // The web server's command; the fixture starts none without one.
  readonly server?: string;
  readonly ci?: boolean;
}

function runPlaywright(
  root: string,
  config: string,
  { server, ci = true }: RunOptions = {},
): { status: number | null; output: string } {
  writeFileSync(
    join(root, "playwright.config.cjs"),
    fixtureConfig(config, server),
  );
  const auditDirectory = mkdtempSync(join(root, "audit-"));
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: "test",
    BUDDY_AUDIT: JSON.stringify({ samples: 1, directory: auditDirectory }),
  };
  if (ci === true) {
    Object.assign(env, { CI: "1" });
  }
  const result = spawnSync(process.execPath, [PLAYWRIGHT, "test"], {
    cwd: root,
    encoding: "utf8",
    timeout: RUN_TIMEOUT_MS,
    env,
  });
  if (result.error !== undefined) {
    throw result.error;
  }
  return { status: result.status, output: result.stdout + result.stderr };
}

function serverOutboxMessage(root: string): string {
  const { EMAIL_OUTBOX_DIR: directory } = suiteEnvironment("server");
  const path = join(root, directory, "active-server-email.json");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify({ subject: "An active run's email" }));
  return path;
}

test("a new server test run has an empty outbox and preserves the earlier run's mail", () => {
  const root = mkdtempSync(resolve("../../node_modules/buddy-playwright-"));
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
  [SYSTEM_CONFIG, AUDIT_CONFIG],
  [AUDIT_CONFIG, SYSTEM_CONFIG],
  [AUDIT_CONFIG, AUDIT_CONFIG],
])(
  "diagnostics from %s and both suite outboxes survive refused startup of %s",
  { timeout: TEST_TIMEOUT_MS },
  (activeConfig, refusedConfig) => {
    // The fixture resolves the installed runner from node_modules and has its
    // own package root so Playwright's default paths also stay in the fixture.
    const root = mkdtempSync(resolve("../../node_modules/buddy-playwright-"));
    try {
      writeFileSync(join(root, "package.json"), "{}");
      writeFileSync(
        join(root, "probe.spec.cjs"),
        `
        const { test } = require("@playwright/test");
        const { mkdirSync, writeFileSync } = require("node:fs");
        const { join } = require("node:path");
        test("produce a diagnostic", async ({}, info) => {
          const path = info.outputPath(${JSON.stringify(DIAGNOSTIC)});
          writeFileSync(path, "active run");
          await info.attach("diagnostic", { path });
          const { EMAIL_OUTBOX_DIR: outbox } = process.env;
          mkdirSync(outbox, { recursive: true });
          writeFileSync(join(outbox, ${JSON.stringify(SYSTEM_EMAIL)}), "{}");
        });
      `,
      );

      const first = runPlaywright(root, activeConfig);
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

      const second = runPlaywright(root, refusedConfig, {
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
      expect(changed).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);

// Playwright gives reporters the web servers' stderr without a test, which
// CI's github and html reporters drop (scripts/test-env/playwright-server-output.ts).
test.each([
  { run: "CI", ci: true },
  { run: "local", ci: false },
])(
  "a $run system test run prints the site's failed setup output once",
  { timeout: TEST_TIMEOUT_MS },
  ({ ci }) => {
    const root = mkdtempSync(resolve("../../node_modules/buddy-playwright-"));
    try {
      writeFileSync(join(root, "package.json"), "{}");
      writeFileSync(
        join(root, "probe.spec.cjs"),
        `require("@playwright/test").test("never runs", () => {});`,
      );
      const lines = SETUP_OUTPUT.map((line) => `'${line}'`).join(" ");
      const { status, output } = runPlaywright(root, SYSTEM_CONFIG, {
        server: `printf '%s\\n' ${lines} >&2; exit 1`,
        ci,
      });
      expect(status, output).toBe(1);
      const printed = output.split("\n");
      for (const line of SETUP_OUTPUT) {
        const copies = printed.filter((text) => text === `[WebServer] ${line}`);
        expect(copies, output).toHaveLength(1);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
