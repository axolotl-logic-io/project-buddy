// The quarantine check (scripts/test-env/quarantine-scan.ts) finds the tests
// that carry the quarantine tag and checks them against test/quarantine.mts.
// The fixtures put the tag in through QUARANTINE_TAG, so this file carries
// no tag of its own.
import { describe, expect, test } from "vitest";
import {
  PLAYWRIGHT_QUARANTINE_TAG,
  QUARANTINE_TAG,
} from "../../../../scripts/test-env/quarantine.mts";
import {
  quarantinedUseCasesIn,
  quarantineProblems,
} from "../../../../scripts/test-env/quarantine-scan.ts";
import type { QuarantinedTest } from "../../../quarantine.mts";

const VITEST_FILE = "test/component/example.test.ts";
const BROWSER_FILE = "test/component-integration/example.browser.test.tsx";
const SPEC_FILE = "test/system/example.spec.ts";

const VITEST_SOURCE = `
describe("use_case_change_tasks", () => {
  test("keeps its place", { tags: ["${QUARANTINE_TAG}"] }, () => {});
  test("stays", () => {});
});
test.each(["a", "b"])("case %s", { tags: ["visual-pointer", "${QUARANTINE_TAG}"] }, () => {});
`;

const BROWSER_SOURCE = `
describe("the theme picker", { tags: ["${QUARANTINE_TAG}"] }, () => {
  test("use_case_choose_theme", () => {});
});
`;

const SPEC_SOURCE = `
test.describe("signing out", () => {
  test("use_case_sign_out", { tag: "${PLAYWRIGHT_QUARANTINE_TAG}" }, async () => {});
  test("use_case_sign_out_everywhere", { tag: ["@webkit", "${PLAYWRIGHT_QUARANTINE_TAG}"] }, async () => {});
});
`;

const SOURCES: [string, string][] = [
  [VITEST_FILE, VITEST_SOURCE],
  [BROWSER_FILE, BROWSER_SOURCE],
  [SPEC_FILE, SPEC_SOURCE],
];

function entry(file: string, title: string): QuarantinedTest {
  return { file, test: title, issue: 1346, since: "2026-12-01" };
}

const ENTRIES = [
  entry(VITEST_FILE, "use_case_change_tasks > keeps its place"),
  entry(VITEST_FILE, "case %s"),
  entry(BROWSER_FILE, "the theme picker"),
  entry(SPEC_FILE, "signing out > use_case_sign_out"),
  entry(SPEC_FILE, "signing out > use_case_sign_out_everywhere"),
];

describe("the quarantine check", () => {
  test("passes when the list names every tagged test, group and test.each", () => {
    expect(quarantineProblems(SOURCES, ENTRIES)).toStrictEqual([]);
  });

  test("passes with no tagged test and an empty list", () => {
    expect(
      quarantineProblems([[VITEST_FILE, 'test("stays", () => {});']], []),
    ).toStrictEqual([]);
  });

  test("accepts a registered test.each written with a table template", () => {
    const source = `
test.each\`
  name
  \${"a"}
\`("case $name", { tags: ["${QUARANTINE_TAG}"] }, () => {});
`;

    expect(
      quarantineProblems(
        [[VITEST_FILE, source]],
        [entry(VITEST_FILE, "case $name")],
      ),
    ).toStrictEqual([]);
  });

  test("names a tagged test the list is missing", () => {
    expect(quarantineProblems(SOURCES, ENTRIES.slice(1))).toStrictEqual([
      `${VITEST_FILE} > use_case_change_tasks > keeps its place: carries the quarantine tag but is missing from test/quarantine.mts. Add it with its flake's open issue and today's date.`,
    ]);
  });

  test("names an entry whose test carries no tag", () => {
    const stale = entry(VITEST_FILE, "use_case_change_tasks > stays");

    expect(quarantineProblems(SOURCES, [...ENTRIES, stale])).toStrictEqual([
      `${VITEST_FILE} > use_case_change_tasks > stays: test/quarantine.mts lists it, but no test or group of that title carries the quarantine tag. Tag it, or take it off the list.`,
    ]);
  });

  test("rejects an entry without an issue, with a malformed day or listed twice", () => {
    const title = "use_case_change_tasks > keeps its place";
    const entries = [
      { ...entry(VITEST_FILE, title), issue: 0, since: "2026-02-30" },
      entry(VITEST_FILE, title),
      ...ENTRIES.slice(1),
    ];

    expect(quarantineProblems(SOURCES, entries)).toStrictEqual([
      `${VITEST_FILE} > ${title}: give the number of its flake's issue.`,
      `${VITEST_FILE} > ${title}: give the day it was quarantined as YYYY-MM-DD, not "2026-02-30".`,
      `${VITEST_FILE} > ${title}: test/quarantine.mts lists it twice.`,
    ]);
  });

  test.each([
    [
      "a Playwright title",
      SPEC_FILE,
      `test("use_case_sign_out ${PLAYWRIGHT_QUARANTINE_TAG}", async () => {});`,
    ],
    [
      "a line comment",
      VITEST_FILE,
      `// @module-tag ${QUARANTINE_TAG}\ntest("stays", () => {});`,
    ],
    [
      "a block comment",
      VITEST_FILE,
      `/** @module-tag ${QUARANTINE_TAG} */\ntest("stays", () => {});`,
    ],
    [
      "a variable",
      VITEST_FILE,
      `const tags = ["${QUARANTINE_TAG}"];\ntest("stays", { tags }, () => {});`,
    ],
    [
      "the other runner's option",
      VITEST_FILE,
      `test("stays", { tag: "${PLAYWRIGHT_QUARANTINE_TAG}" }, () => {});`,
    ],
  ])("rejects the tag in %s", (_place, file, source) => {
    const problems = quarantineProblems([[file, source]], []);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(
      `${file}:1: quarantine a test only through its options`,
    );
  });

  test("rejects a tagged test without a literal title", () => {
    const source = `describe(name, () => {\n  test("stays", { tags: ["${QUARANTINE_TAG}"] }, () => {});\n});`;

    expect(quarantineProblems([[VITEST_FILE, source]], [])).toStrictEqual([
      `${VITEST_FILE}:2: give the quarantined test, and each group around it, a literal title, so test/quarantine.mts can name it.`,
    ]);
  });
});

describe("quarantine scan", () => {
  test("excuses the use case of a registered group when all its tests carry the tag", () => {
    expect(
      quarantinedUseCasesIn([[BROWSER_FILE, BROWSER_SOURCE]], ENTRIES),
    ).toStrictEqual(new Set(["use_case_choose_theme"]));
  });

  test.each(["skip", "todo", "fails"])(
    "requires evidence when another primary test is marked %s",
    (modifier) => {
      const source = `
describe("use_case_change_tasks", () => {
  test("flaky", { tags: ["${QUARANTINE_TAG}"] }, () => {});
  test.${modifier}("steady", () => {});
});`;

      expect(
        quarantinedUseCasesIn(
          [[VITEST_FILE, source]],
          [entry(VITEST_FILE, "use_case_change_tasks > flaky")],
        ),
      ).toStrictEqual(new Set());
    },
  );

  test("requires evidence when an untagged primary test is in another file", () => {
    expect(
      quarantinedUseCasesIn(
        [
          [SPEC_FILE, SPEC_SOURCE],
          [
            "test/system/other.spec.ts",
            'test.skip("use_case_sign_out", () => {});',
          ],
        ],
        ENTRIES,
      ),
    ).toStrictEqual(new Set(["use_case_sign_out_everywhere"]));
  });

  test("checks rendered title evidence, so a slug in a test body never excuses a use case", () => {
    const source = `test("flaky", { tags: ["${QUARANTINE_TAG}"] }, () => {
    log("use_case_change_tasks");
  });`;

    expect(
      quarantinedUseCasesIn(
        [[VITEST_FILE, source]],
        [entry(VITEST_FILE, "flaky")],
      ),
    ).toStrictEqual(new Set());
  });
});
