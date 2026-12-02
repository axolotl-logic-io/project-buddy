import { expect, test } from "vitest";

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

test("shell tests locate output by content and block boundaries", () => {
  expect(Object.keys(SCRIPTS)).toContain(
    "/test/component-integration/scripts/test.test.sh",
  );
  const violations: string[] = [];
  for (const [file, source] of Object.entries(SCRIPTS)) {
    for (const match of source.matchAll(LOGICAL_LINE)) {
      const [line] = match;
      if (
        !COMMENT.test(line) &&
        GREP_CONTEXT.test(line.replace(CONTINUATION, ""))
      ) {
        const lineNumber = source.slice(0, match.index).split("\n").length;
        violations.push([file, lineNumber].join(":"));
      }
    }
  }
  expect(
    violations,
    "Match lines by content or use block_contains_lines from output-test-kit.sh.",
  ).toStrictEqual([]);
});
