// Finds the tests that carry the quarantine tag by reading the test files'
// source, and checks them against the quarantine list (test/quarantine.mts):
// every tagged test needs an entry, and every entry a tagged test. A test is
// tagged one way per runner, in its options: `tags: ["quarantined"]` in a
// Vitest file and `tag: "@quarantined"` in a Playwright spec. The tag
// anywhere else, such as in a title or a variable, is a problem, so no test
// leaves the list's sight.
//
// It reads the files from apps/web, the working directory of every test
// task. No import.meta: Playwright loads its reporters as CommonJS.
import { globSync, readFileSync } from "node:fs";
import ts from "typescript";
import {
  QUARANTINED_TESTS,
  type QuarantinedTest,
} from "../../test/quarantine.mts";
import { SLUG_TITLE, type UseCaseLane } from "./primary-use-case-lanes.ts";
import {
  laneOf,
  PLAYWRIGHT_QUARANTINE_TAG,
  QUARANTINE_TAG,
  quarantinedIn,
} from "./quarantine.mts";

// A test or group that carries the quarantine tag. `test` is its titles
// from the file's outermost group, joined by " > ".
interface TaggedTest {
  readonly file: string;
  readonly test: string;
  // The use-case slugs in its titles and in its tests' and groups' titles.
  readonly useCases: readonly string[];
}

interface TagScan {
  readonly tagged: readonly TaggedTest[];
  readonly problems: readonly string[];
}

interface TagOption {
  readonly name: "tags" | "tag";
  readonly tag: string;
}

// The files that can declare tests: test/ holds them all, and a test file
// elsewhere would still run.
const TEST_SOURCES = ["test/**/*.{ts,tsx,mts}", "**/*.test.{ts,tsx,mts}"];
const NOT_SOURCES = ["**/node_modules/**", ".next/**", "playwright-runs/**"];
const GROUP_CALLS = new Set(["describe", "suite"]);
const DAY = /^\d{4}-\d{2}-\d{2}$/u;
const DAY_LENGTH = 10;
const REGISTRY = "test/quarantine.mts";

function optionFor(file: string): TagOption {
  if (laneOf(file) === "system") {
    return { name: "tag", tag: PLAYWRIGHT_QUARANTINE_TAG };
  }
  return { name: "tags", tag: QUARANTINE_TAG };
}

function keyOf({ file, test }: { file: string; test: string }): string {
  return `${file} > ${test}`;
}

// The names a call's callee is made of: ["test", "describe", "serial"] for
// test.describe.serial(...), and ["describe", "each"] for
// describe.each(table)(...).
function calleeNames(expression: ts.Expression): string[] {
  if (ts.isIdentifier(expression)) {
    return [expression.text];
  }
  if (ts.isPropertyAccessExpression(expression)) {
    return [...calleeNames(expression.expression), expression.name.text];
  }
  if (ts.isCallExpression(expression)) {
    return calleeNames(expression.expression);
  }
  return [];
}

function literalText(node: ts.Node | undefined): string | undefined {
  if (node !== undefined && ts.isStringLiteralLike(node)) {
    return node.text;
  }
  return undefined;
}

// The string literals of the option `name` in a call's options argument.
function optionLiterals(
  call: ts.CallExpression,
  name: string,
): ts.StringLiteralLike[] {
  const literals: ts.StringLiteralLike[] = [];
  for (const argument of call.arguments) {
    if (ts.isObjectLiteralExpression(argument)) {
      for (const property of argument.properties) {
        if (
          ts.isPropertyAssignment(property) &&
          ts.isIdentifier(property.name) &&
          property.name.text === name
        ) {
          const { initializer } = property;
          let values: readonly ts.Expression[] = [initializer];
          if (ts.isArrayLiteralExpression(initializer)) {
            values = initializer.elements;
          }
          literals.push(...values.filter(ts.isStringLiteralLike));
        }
      }
    }
  }
  return literals;
}

// The call's title and its groups' titles, outermost first, or undefined
// when one of them isn't a literal.
function titlePath(call: ts.CallExpression): string[] | undefined {
  const own = literalText(call.arguments[0]);
  if (own === undefined) {
    return undefined;
  }
  const titles = [own];
  for (let node = call.parent; node !== undefined; node = node.parent) {
    if (
      ts.isCallExpression(node) &&
      calleeNames(node.expression).some((name) => GROUP_CALLS.has(name))
    ) {
      const title = literalText(node.arguments[0]);
      if (title === undefined) {
        return undefined;
      }
      titles.unshift(title);
    }
  }
  return titles;
}

function slugsWithin(
  call: ts.CallExpression,
  titles: readonly string[],
): string[] {
  const slugs = new Set(titles.filter((title) => SLUG_TITLE.test(title)));
  function visit(node: ts.Node): void {
    const text = literalText(node);
    if (text !== undefined && SLUG_TITLE.test(text)) {
      slugs.add(text);
    }
    ts.forEachChild(node, visit);
  }
  for (const argument of call.arguments) {
    visit(argument);
  }
  return [...slugs];
}

function mentionsTag(node: ts.Node): boolean {
  if (
    !(
      ts.isStringLiteralLike(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    )
  ) {
    return false;
  }
  return (
    node.text === QUARANTINE_TAG ||
    node.text.includes(PLAYWRIGHT_QUARANTINE_TAG)
  );
}

// The tests a test file's source tags, and the tags it puts anywhere else.
function scanSource(file: string, source: string): TagScan {
  const option = optionFor(file);
  let kind = ts.ScriptKind.TS;
  if (file.endsWith(".tsx")) {
    kind = ts.ScriptKind.TSX;
  }
  const root = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    kind,
  );
  const placed = new Set<ts.Node>();
  const tagged: TaggedTest[] = [];
  const problems: string[] = [];
  function where(node: ts.Node): string {
    const { line } = root.getLineAndCharacterOfPosition(node.getStart(root));
    return `${file}:${line + 1}`;
  }
  // A call's tag literals are marked before its arguments are visited.
  function visit(node: ts.Node): void {
    if (ts.isCallExpression(node)) {
      const marks = optionLiterals(node, option.name).filter(
        ({ text }) => text === option.tag,
      );
      for (const mark of marks) {
        placed.add(mark);
      }
      const titles = titlePath(node);
      if (marks.length > 0 && titles === undefined) {
        problems.push(
          `${where(node)}: give the quarantined test, and each group around it, a literal title, so ${REGISTRY} can name it.`,
        );
      } else if (marks.length > 0 && titles !== undefined) {
        tagged.push({
          file,
          test: titles.join(" > "),
          useCases: slugsWithin(node, titles),
        });
      }
    } else if (mentionsTag(node) && !placed.has(node)) {
      problems.push(
        `${where(node)}: quarantine a test only through its options, as \`${option.name}: ${JSON.stringify(option.tag)}\` or in an array there.`,
      );
    }
    ts.forEachChild(node, visit);
  }
  visit(root);
  return { tagged, problems };
}

function isDay(day: string): boolean {
  const time = Date.parse(day);
  return (
    DAY.test(day) &&
    !Number.isNaN(time) &&
    new Date(time).toISOString().slice(0, DAY_LENGTH) === day
  );
}

function entryProblems(
  entries: readonly QuarantinedTest[],
  tagged: ReadonlySet<string>,
): string[] {
  const problems: string[] = [];
  const listed = new Set<string>();
  for (const entry of entries) {
    const key = keyOf(entry);
    if (listed.has(key)) {
      problems.push(`${key}: ${REGISTRY} lists it twice.`);
    }
    listed.add(key);
    if (!tagged.has(key)) {
      problems.push(
        `${key}: ${REGISTRY} lists it, but no test or group of that title carries the quarantine tag. Tag it, or take it off the list.`,
      );
    }
    if (!Number.isSafeInteger(entry.issue) || entry.issue <= 0) {
      problems.push(`${key}: give the number of its flake's issue.`);
    }
    if (!isDay(entry.since)) {
      problems.push(
        `${key}: give the day it was quarantined as YYYY-MM-DD, not ${JSON.stringify(entry.since)}.`,
      );
    }
  }
  for (const key of tagged) {
    if (!listed.has(key)) {
      problems.push(
        `${key}: carries the quarantine tag but is missing from ${REGISTRY}. Add it with its flake's open issue and today's date.`,
      );
    }
  }
  return problems;
}

// What disagrees between test files, given as [file from apps/web, source]
// pairs, and the quarantine entries; empty when they agree.
function quarantineProblems(
  sources: Iterable<readonly [string, string]>,
  entries: readonly QuarantinedTest[],
): string[] {
  const problems: string[] = [];
  const tagged = new Set<string>();
  for (const [file, source] of sources) {
    const scan = scanSource(file, source);
    problems.push(...scan.problems);
    for (const test of scan.tagged) {
      tagged.add(keyOf(test));
    }
  }
  return [...problems, ...entryProblems(entries, tagged)];
}

// What disagrees between the site's test files and test/quarantine.mts.
function siteQuarantineProblems(): string[] {
  const files = new Set(globSync(TEST_SOURCES, { exclude: NOT_SOURCES }));
  return quarantineProblems(
    [...files]
      .sort()
      .map((file): [string, string] => [file, readFileSync(file, "utf8")]),
    QUARANTINED_TESTS,
  );
}

// The use cases whose tests in the lane's task are quarantined.
function quarantinedUseCases(lane: UseCaseLane): Set<string> {
  const entries = quarantinedIn(lane);
  const keys = new Set(entries.map(keyOf));
  const slugs = new Set<string>();
  for (const file of new Set(entries.map((entry) => entry.file))) {
    for (const test of scanSource(file, readFileSync(file, "utf8")).tagged) {
      if (keys.has(keyOf(test))) {
        for (const slug of test.useCases) {
          slugs.add(slug);
        }
      }
    }
  }
  return slugs;
}

export type { TaggedTest };
export {
  quarantinedUseCases,
  quarantineProblems,
  scanSource,
  siteQuarantineProblems,
};
