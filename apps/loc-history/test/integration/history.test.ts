import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { scratchDirectory } from "../../../web/test/support/scratch-directory.mts";
import { subprocesses } from "../../../web/test/support/subprocess-test-kit.mts";
import { directoryOf, isTestFile, measureHistory } from "../../src/history.ts";

// Git reads no user or system settings, and every commit has a fixed date.
const GIT_ENV = {
  PATH: "/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Fixture",
  GIT_AUTHOR_EMAIL: "fixture@example.test",
  GIT_COMMITTER_NAME: "Fixture",
  GIT_COMMITTER_EMAIL: "fixture@example.test",
};

let repository: string;

async function git(args: readonly string[], day = "2026-01-01"): Promise<void> {
  const date = `${day}T12:00:00Z`;
  await subprocesses().run("git", args, {
    cwd: repository,
    env: {
      ...GIT_ENV,
      GIT_AUTHOR_DATE: date,
      GIT_COMMITTER_DATE: date,
    },
  });
}

async function write(file: string, text: string): Promise<void> {
  const target = path.join(repository, file);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, text);
}

// main: add root config and src/a.ts plus notes.md, then merge a branch that
// adds apps/web files, then remove src/a.ts. The branch's own commit is not on
// main's first-parent line.
async function buildFixture(): Promise<void> {
  await git(["init", "--quiet", "--initial-branch=main"]);
  await write("package.json", '{"name":"fixture"}\n');
  await write("src/a.ts", 'import { b } from "./b.ts";\n\n// Add.\nb();\n');
  await write("notes.md", "# Notes\n");
  await git(["add", "."]);
  await git(["commit", "--quiet", "-m", "Add a"]);
  await git(["switch", "--quiet", "-c", "feature"]);
  await write("apps/web/src/page.ts", "const x = 1;\nconst y = 2;\n");
  await write("apps/web/test/page.test.ts", "expect(1).toBe(1);\n");
  await write("apps/web/scripts/check.sh", "#!/bin/sh\necho ok\n");
  await git(["add", "."]);
  await git(["commit", "--quiet", "-m", "Add web"], "2026-01-02");
  await git(["switch", "--quiet", "main"]);
  await git(
    ["merge", "--quiet", "--no-ff", "-m", "Merge feature", "feature"],
    "2026-01-03",
  );
  await git(["rm", "--quiet", "src/a.ts"]);
  await git(["commit", "--quiet", "-m", "Remove a"], "2026-01-04");
}

describe("directoryOf", () => {
  test("buckets root, apps/web/src/*, apps/web/test/*, apps/* and top-level paths", () => {
    expect([
      directoryOf("package.json"),
      directoryOf("apps/web/src/routes.ts"),
      directoryOf("apps/web/src/app/page.tsx"),
      directoryOf("apps/web/src/components/home/card.tsx"),
      directoryOf("apps/web/test/quarantine.mts"),
      directoryOf("apps/web/test/unit/a.test.ts"),
      directoryOf("apps/web/next.config.ts"),
      directoryOf("apps/web/scripts/build.ts"),
      directoryOf("apps/loc-history/src/main.ts"),
      directoryOf("scripts/release.sh"),
    ]).toStrictEqual([
      "/",
      "/apps/web/src",
      "/apps/web/src/app",
      "/apps/web/src/components",
      "/apps/web/test",
      "/apps/web/test/unit",
      "/apps/web",
      "/apps/web",
      "/apps/loc-history",
      "/scripts",
    ]);
  });
});

describe("isTestFile", () => {
  test("identifies test folders and *.test.* / *.spec.* files", () => {
    expect([
      isTestFile("apps/web/test/unit/a.ts"),
      isTestFile("e2e/login.spec.ts"),
      isTestFile(".github/scripts/ci.test.sh"),
      isTestFile("apps/web/src/page.tsx"),
      isTestFile("apps/web/vitest.config.mts"),
      isTestFile("apps/issue-pipeline/tsconfig.test.json"),
    ]).toStrictEqual([true, true, true, false, false, false]);
  });
});

describe("measureHistory", () => {
  beforeEach(async () => {
    repository = scratchDirectory("loc-history");
    await buildFixture();
  });

  afterEach(async () => {
    await rm(repository, { recursive: true, force: true });
  });

  test("measures tests and production code by directory on the first-parent line", async () => {
    const snapshots = await measureHistory(repository, "main");

    expect(
      snapshots.map(({ subject, date, production, tests, directories }) => ({
        subject,
        date,
        production,
        tests,
        directories: Object.fromEntries(
          [...directories.entries()].sort(([a], [b]) => a.localeCompare(b)),
        ),
      })),
    ).toStrictEqual([
      {
        subject: "Add a",
        date: "2026-01-01T12:00:00Z",
        production: { files: 2, lines: 2 },
        tests: { files: 0, lines: 0 },
        directories: {
          "/": {
            production: { files: 1, lines: 1 },
            tests: { files: 0, lines: 0 },
          },
          "/src": {
            production: { files: 1, lines: 1 },
            tests: { files: 0, lines: 0 },
          },
        },
      },
      {
        subject: "Merge feature",
        date: "2026-01-03T12:00:00Z",
        production: { files: 4, lines: 5 },
        tests: { files: 1, lines: 1 },
        directories: {
          "/": {
            production: { files: 1, lines: 1 },
            tests: { files: 0, lines: 0 },
          },
          "/apps/web": {
            production: { files: 1, lines: 1 },
            tests: { files: 0, lines: 0 },
          },
          "/apps/web/src": {
            production: { files: 1, lines: 2 },
            tests: { files: 0, lines: 0 },
          },
          "/apps/web/test": {
            production: { files: 0, lines: 0 },
            tests: { files: 1, lines: 1 },
          },
          "/src": {
            production: { files: 1, lines: 1 },
            tests: { files: 0, lines: 0 },
          },
        },
      },
      {
        subject: "Remove a",
        date: "2026-01-04T12:00:00Z",
        production: { files: 3, lines: 4 },
        tests: { files: 1, lines: 1 },
        directories: {
          "/": {
            production: { files: 1, lines: 1 },
            tests: { files: 0, lines: 0 },
          },
          "/apps/web": {
            production: { files: 1, lines: 1 },
            tests: { files: 0, lines: 0 },
          },
          "/apps/web/src": {
            production: { files: 1, lines: 2 },
            tests: { files: 0, lines: 0 },
          },
          "/apps/web/test": {
            production: { files: 0, lines: 0 },
            tests: { files: 1, lines: 1 },
          },
        },
      },
    ]);
  });

  test("rejects a ref that names no commit", async () => {
    await expect(measureHistory(repository, "missing")).rejects.toThrow(
      "missing",
    );
  });
});
