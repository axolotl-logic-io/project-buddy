import { describe, expect, test } from "vitest";

const SCRIPTS = import.meta.glob<string>(
  "/test/component-integration/**/*.sh",
  {
    eager: true,
    query: "?raw",
    import: "default",
  },
);
const LOGICAL_LINE = /(?:\\\n|[^\n])+/gu;
const COMMENT = /^\s*#/u;
const CONTINUATION = /\\\n/gu;
// Match direct grep invocations, including bundled flags and long options.
// A standalone -- ends the option list.
const GREP_CONTEXT =
  /(?:^|[^\w./-])(?:[\w./-]+\/)?grep[ \t]+(?:-(?!-[ \t])[^ \t;&|()<>"']+[ \t]+)*(?:--(?:after-context|before-context|context)(?:=[0-9]+)?|-[A-Za-z]*[ABC][0-9]*|-[0-9]+)(?=[ \t;&|()<>]|$)/u;

describe("shell output", () => {
  test("shell tests locate output by content and block boundaries", () => {
    expect(Object.keys(SCRIPTS)).toContain(
      "/test/component-integration/scripts/test.test.sh",
    );

    const violations = Object.entries(SCRIPTS).flatMap(([file, source]) =>
      [...source.matchAll(LOGICAL_LINE)]
        .filter(
          ([line]) =>
            !COMMENT.test(line) &&
            GREP_CONTEXT.test(line.replace(CONTINUATION, "")),
        )
        .map(({ index }) =>
          [file, source.slice(0, index).split("\n").length].join(":"),
        ),
    );

    expect(
      violations,
      "Match lines by content or use block_contains_lines from output-test-kit.sh.",
    ).toStrictEqual([]);
  });
});
