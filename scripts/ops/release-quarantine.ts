// The release PR lists tests CI skips on pull requests into integration (apps/web/test/quarantine.mts). The
// release PR runs them with the rest of the suite.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createSubprocesses } from "../../apps/web/scripts/subprocesses.mts";
import { GIT_METADATA_BUDGET } from "../subprocess-budgets.ts";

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
    "- Quarantined tests: CI skips these on pull requests into integration. This release runs them with the rest of the suite:",
    ...tests.map(
      ({ file, test, issue, since }) =>
        `  - \`${file}\` > ${test}: #${issue}, quarantined since ${since}.`,
    ),
  ];
}

// The quarantined tests in a copy of the list, which has no imports, so it
// loads on its own.
async function quarantinedTestsIn(source: string): Promise<QuarantinedTest[]> {
  const directory = await mkdtemp(join(tmpdir(), "release-quarantine-"));
  try {
    const path = join(directory, "quarantine.mts");
    await writeFile(path, source);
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
    await rm(directory, { recursive: true, force: true });
  }
}

// The quarantined tests on a commit.
async function quarantinedTestsAt(commit: string): Promise<QuarantinedTest[]> {
  const subprocess = createSubprocesses(GIT_METADATA_BUDGET);
  const { stdout } = await subprocess.run("git", [
    "show",
    `${commit}:${REGISTRY}`,
  ]);
  return await quarantinedTestsIn(stdout);
}

export type { QuarantinedTest };
export { quarantinedTestsAt, quarantinedTestsIn, quarantineLines };
