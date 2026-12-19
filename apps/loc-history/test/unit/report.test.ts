import { describe, expect, test } from "vitest";
import type { Snapshot } from "../../src/history.ts";
import { renderReport } from "../../src/report.ts";

// An agent passes the whole page to T3 Code's HTML render tool, so the page
// stays far under the tool's 512,000-character limit.
const DISPLAY_BUDGET = 60_000;
const SUBJECT_LIMIT = 72;
const LONG_HISTORY = 5000;
const DAY_MS = 86_400_000;
const START: number = Date.parse("2026-01-01T00:00:00Z");
const HEX = 16;
const HASH_LENGTH = 40;
// The first commit's counts; each later commit adds to them.
const FIRST_PROD_FILES = 6;
const FIRST_TEST_FILES = 4;
const FIRST_PROD_LINES = 600;
const FIRST_TEST_LINES = 400;
const PROD_GROWTH = 25;
const TEST_GROWTH = 12;
const SMALL_BUCKET_LINES = 20;
const LARGE_BUCKET_LINES = 5000;
const EXTRA_BUCKETS = 6;
const ZERO_COUNTS = { files: 0, lines: 0 } as const;
// Attributes that would make the page load something.
const LOADS_RESOURCE = /\b(?:src|href)=/u;
const MENTIONED_EXCLUDED = /\b(?:comment|comments|blank|import|imports)\b/iu;

function snapshot(index: number, subject: string): Snapshot {
  const production = {
    files: FIRST_PROD_FILES + index,
    lines: FIRST_PROD_LINES + index * PROD_GROWTH,
  };
  const tests = {
    files: FIRST_TEST_FILES + index,
    lines: FIRST_TEST_LINES + index * TEST_GROWTH,
  };
  return {
    commit: index.toString(HEX).padStart(HASH_LENGTH, "0"),
    date: new Date(START + index * DAY_MS).toISOString(),
    subject,
    production,
    tests,
    directories: new Map([
      ["/apps/web/src", { production, tests: ZERO_COUNTS }],
      ["/apps/web/test", { production: ZERO_COUNTS, tests }],
    ]),
  };
}

describe("renderReport", () => {
  test("shows the latest commit's production, test and total counts", () => {
    const html = renderReport({
      snapshots: [snapshot(0, "First"), snapshot(1, "Second")],
      repository: "example",
      ref: "main",
    });

    expect(html).toContain("1,037");
    expect(html).toContain("625");
    expect(html).toContain("412");
    expect(html).toContain("2 commits from 2026-01-01 to 2026-01-02");
  });

  test("escapes commit subjects", () => {
    const html = renderReport({
      snapshots: [snapshot(0, "Fix <script>x</script> & y")],
      repository: "example",
      ref: "main",
    });

    expect(html).not.toContain("<script>x");
    expect(html).toContain("Fix &lt;script&gt;x&lt;/script&gt; &amp; y");
  });

  test("says when there is no history to measure", () => {
    const html = renderReport({
      snapshots: [],
      repository: "empty",
      ref: "main",
    });

    expect(html).toContain("empty at main has no commits to measure.");
  });

  test("fits a long history in the display budget, loading nothing", () => {
    const snapshots = Array.from({ length: LONG_HISTORY }, (_, index) =>
      snapshot(index, `Merge pull request #${index} from a/branch-name`),
    );
    const html = renderReport({ snapshots, repository: "big", ref: "main" });

    expect(html.length).toBeLessThan(DISPLAY_BUDGET);
    expect(html).not.toMatch(LOADS_RESOURCE);
    expect(html).toContain("Each point is the last commit of its quarter.");
  });

  test("cuts long subjects to one tooltip line", () => {
    const subject = "Merge ".repeat(SUBJECT_LIMIT);
    const html = renderReport({
      snapshots: [snapshot(0, subject)],
      repository: "example",
      ref: "main",
    });

    expect(html).toContain(`${subject.slice(0, SUBJECT_LIMIT - 1).trimEnd()}…`);
  });

  test("shows Tests vs. Production Code and scoped directory breakdowns", () => {
    const directories = new Map([
      [
        "/apps/web/src",
        {
          production: { files: 1, lines: SMALL_BUCKET_LINES },
          tests: ZERO_COUNTS,
        },
      ],
      [
        "/apps/web/test",
        {
          production: ZERO_COUNTS,
          tests: { files: 1, lines: SMALL_BUCKET_LINES },
        },
      ],
      [
        "/scripts",
        {
          production: { files: 1, lines: LARGE_BUCKET_LINES },
          tests: ZERO_COUNTS,
        },
      ],
      [
        "/.github",
        {
          production: ZERO_COUNTS,
          tests: { files: 1, lines: LARGE_BUCKET_LINES },
        },
      ],
    ]);
    for (let index = 0; index < EXTRA_BUCKETS + 2; index += 1) {
      directories.set(`/apps/web/src/mod-${index}`, {
        production: { files: 1, lines: LARGE_BUCKET_LINES - index },
        tests: ZERO_COUNTS,
      });
      directories.set(`/apps/web/test/suite-${index}`, {
        production: ZERO_COUNTS,
        tests: { files: 1, lines: LARGE_BUCKET_LINES - index },
      });
    }
    const html = renderReport({
      snapshots: [
        {
          commit: "0".repeat(HASH_LENGTH),
          date: new Date(START).toISOString(),
          subject: "Initial commit",
          production: { files: 10, lines: 45_000 },
          tests: { files: 10, lines: 45_000 },
          directories,
        },
      ],
      repository: "example",
      ref: "main",
    });

    expect(html).toContain('id="tests-vs-production"');
    expect(html).toContain('id="production-by-directory"');
    expect(html).toContain('id="tests-by-directory"');
    expect(html).toContain('"/apps/web/src/mod-0"');
    expect(html).toContain('"/apps/web/test/suite-0"');
    expect(html).not.toContain('"/scripts"');
    expect(html).not.toContain('"/.github"');
    expect(html).toContain("Other directories");
    expect(html).toContain(">/apps/web/src<");
    expect(html).toContain('"Other"');
    expect(html).not.toMatch(MENTIONED_EXCLUDED);
  });

  test("omits directories that no longer exist from named chart series", () => {
    const html = renderReport({
      snapshots: [
        {
          commit: "0".repeat(HASH_LENGTH),
          date: new Date(START).toISOString(),
          subject: "Before cleanup",
          production: { files: 2, lines: LARGE_BUCKET_LINES },
          tests: { files: 2, lines: FIRST_TEST_LINES },
          directories: new Map([
            [
              "/apps/web/src/legacy",
              {
                production: { files: 2, lines: LARGE_BUCKET_LINES },
                tests: ZERO_COUNTS,
              },
            ],
            [
              "/apps/web/test/old-e2e",
              {
                production: ZERO_COUNTS,
                tests: { files: 2, lines: FIRST_TEST_LINES },
              },
            ],
          ]),
        },
        snapshot(1, "Cleaned up"),
      ],
      repository: "example",
      ref: "main",
    });

    expect(html).not.toContain('"/apps/web/src/legacy"');
    expect(html).not.toContain(">/apps/web/src/legacy<");
    expect(html).not.toContain('"/apps/web/test/old-e2e"');
    expect(html).not.toContain(">/apps/web/test/old-e2e<");
    expect(html).toContain('"Other"');
    expect(html).toContain(`[${LARGE_BUCKET_LINES},0]`);
    expect(html).toContain(`[${FIRST_TEST_LINES},0]`);
  });
});
