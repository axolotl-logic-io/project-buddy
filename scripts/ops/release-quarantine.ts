// The release PR's quarantine check: the tests that integration's CI skips
// as quarantined (apps/web/test/quarantine.mts), which the release PR's CI
// runs anyway. `mise run deploy` lists them among the release checks.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const REGISTRY = "apps/web/test/quarantine.mts";

interface QuarantinedTest {
  readonly file: string;
  readonly test: string;
  readonly issue: number;
  readonly since: string;
}

function isQuarantinedTest(value: unknown): value is QuarantinedTest {
  return (
    typeof value === "object" &&
    value !== null &&
    "file" in value &&
    typeof value.file === "string" &&
    "test" in value &&
    typeof value.test === "string" &&
    "issue" in value &&
    typeof value.issue === "number" &&
    "since" in value &&
    typeof value.since === "string"
  );
}

// The release check's lines for the quarantined tests.
function quarantineLines(tests: readonly QuarantinedTest[]): string[] {
  if (tests.length === 0) {
    return ["- Quarantined tests: none."];
  }
  return [
    "- Quarantined tests: integration's CI skipped these, and this PR's CI runs them. Check that they pass before merging:",
    ...tests.map(
      ({ file, test, issue, since }) =>
        `  - \`${file}\` > ${test}: #${issue}, quarantined since ${since}.`,
    ),
  ];
}

// The quarantined tests in a copy of the list, which has no imports, so it
// loads on its own.
async function quarantinedTestsIn(source: string): Promise<QuarantinedTest[]> {
  const directory = mkdtempSync(join(tmpdir(), "release-quarantine-"));
  try {
    const path = join(directory, "quarantine.mts");
    writeFileSync(path, source);
    const registry: unknown = await import(pathToFileURL(path).href);
    if (
      typeof registry === "object" &&
      registry !== null &&
      "QUARANTINED_TESTS" in registry &&
      Array.isArray(registry.QUARANTINED_TESTS) &&
      registry.QUARANTINED_TESTS.every(isQuarantinedTest)
    ) {
      return registry.QUARANTINED_TESTS;
    }
    throw new Error(`${REGISTRY} doesn't export a QUARANTINED_TESTS list`);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

// The quarantined tests on a commit.
function quarantinedTestsAt(commit: string): Promise<QuarantinedTest[]> {
  return quarantinedTestsIn(
    execFileSync("git", ["show", `${commit}:${REGISTRY}`], {
      encoding: "utf8",
    }),
  );
}

export type { QuarantinedTest };
export { quarantinedTestsAt, quarantinedTestsIn, quarantineLines };
