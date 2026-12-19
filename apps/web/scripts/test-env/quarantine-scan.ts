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
}

interface UseCaseTest {
  readonly slugs: readonly string[];
  readonly taggedTitles: readonly string[];
}

interface TagScan {
  readonly useCaseTests: readonly UseCaseTest[];
  readonly tagged: readonly TaggedTest[];
  readonly problems: readonly string[];
}

interface TagOption {
  readonly name: "tags" | "tag";
  readonly tag: string;
}

// Scan test/ for Playwright specs and Vitest suites, and pick up Vitest test
// files anywhere so misplaced test files still get checked.
const TEST_SOURCES = ["test/**/*.{ts,tsx,mts}", "**/*.test.{ts,tsx,mts}"];
const NOT_SOURCES = ["**/node_modules/**", ".next/**", "playwright-runs/**"];
const GROUP_CALLS = new Set(["describe", "suite"]);
const TEST_CALLS = new Set(["it", "test"]);
const MODIFIERS = new Set([
  "concurrent",
  "each",
  "extend",
  "fails",
  "fixme",
  "for",
  "only",
  "parallel",
  "runIf",
  "sequential",
  "serial",
  "skip",
  "skipIf",
  "todo",
]);
// Vitest searches the raw source for module-tag directives.
const MODULE_TAG = /(?:\/\/|\*)\s*@module-tag\s+(?<tag>[\w\-/]+)\b/gu;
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
  if (ts.isTaggedTemplateExpression(expression)) {
    return calleeNames(expression.tag);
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

function declaration(call: ts.CallExpression): "group" | "test" | undefined {
  const [first = "", second = ""] = calleeNames(call.expression).filter(
    (name) => !MODIFIERS.has(name),
  );
  if (GROUP_CALLS.has(first) || (first === "test" && second === "describe")) {
    return "group";
  }
  if (TEST_CALLS.has(first) && second === "") {
    return "test";
  }
  return undefined;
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
  let scriptKind = ts.ScriptKind.TS;
  if (file.endsWith(".tsx")) {
    scriptKind = ts.ScriptKind.TSX;
  }
  const root = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );
  const placed = new Set<ts.Node>();
  const tagged: TaggedTest[] = [];
  const useCaseTests: UseCaseTest[] = [];
  const problems: string[] = [];
  const misplaced = `quarantine a test only through its options, as \`${option.name}: ${JSON.stringify(option.tag)}\` or in an array there.`;
  function where(position: number): string {
    const { line } = root.getLineAndCharacterOfPosition(position);
    return `${file}:${line + 1}`;
  }
  for (const match of source.matchAll(MODULE_TAG)) {
    const { tag } = match.groups ?? {};
    if (tag === QUARANTINE_TAG) {
      problems.push(`${where(match.index)}: ${misplaced}`);
    }
  }

  function visit(
    node: ts.Node,
    groups: readonly (string | undefined)[],
    inheritedTags: readonly string[],
  ): void {
    let childGroups = groups;
    let tags = inheritedTags;
    if (ts.isCallExpression(node)) {
      const kind = declaration(node);
      const own = literalText(node.arguments[0]);
      if (kind !== undefined) {
        const titles = [...groups, own];
        const marks = optionLiterals(node, option.name).filter(
          ({ text }) => text === option.tag,
        );
        for (const mark of marks) {
          placed.add(mark);
        }
        if (marks.length > 0) {
          if (titles.includes(undefined)) {
            problems.push(
              `${where(node.getStart(root))}: give the quarantined test, and each group around it, a literal title, so ${REGISTRY} can name it.`,
            );
          } else {
            const test = titles.join(" > ");
            tagged.push({ file, test });
            tags = [...tags, test];
          }
        }
        if (kind === "group") {
          childGroups = titles;
        } else if (own !== undefined || node.arguments.length > 1) {
          const slugs = titles.filter(
            (title): title is string =>
              title !== undefined && SLUG_TITLE.test(title),
          );
          useCaseTests.push({ slugs, taggedTitles: tags });
        }
      }
    } else if (mentionsTag(node) && !placed.has(node)) {
      problems.push(`${where(node.getStart(root))}: ${misplaced}`);
    }
    ts.forEachChild(node, (child) => {
      visit(child, childGroups, tags);
    });
  }
  visit(root, [], []);
  return { tagged, useCaseTests, problems };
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

function* siteTestSources(lane?: UseCaseLane): Generator<[string, string]> {
  const files = new Set(globSync(TEST_SOURCES, { exclude: NOT_SOURCES }));
  for (const file of [...files].sort()) {
    if (lane === undefined || laneOf(file) === lane) {
      yield [file, readFileSync(file, "utf8")];
    }
  }
}

// What disagrees between the site's test files and test/quarantine.mts.
function siteQuarantineProblems(): string[] {
  return quarantineProblems(siteTestSources(), QUARANTINED_TESTS);
}

// Use cases with primary tests that all inherit a registered quarantine
// tag or carry one themselves. Only test and group titles supply slugs.
function quarantinedUseCasesIn(
  sources: Iterable<readonly [string, string]>,
  entries: readonly QuarantinedTest[],
): Set<string> {
  const keys = new Set(entries.map(keyOf));
  const quarantined = new Set<string>();
  const untagged = new Set<string>();
  for (const [file, source] of sources) {
    for (const { slugs, taggedTitles } of scanSource(file, source)
      .useCaseTests) {
      let cases = untagged;
      if (taggedTitles.some((test) => keys.has(keyOf({ file, test })))) {
        cases = quarantined;
      }
      for (const slug of slugs) {
        cases.add(slug);
      }
    }
  }
  return quarantined.difference(untagged);
}

function quarantinedUseCases(lane: UseCaseLane): Set<string> {
  const entries = quarantinedIn(lane);
  if (entries.length === 0) {
    return new Set();
  }
  return quarantinedUseCasesIn(siteTestSources(lane), entries);
}

export {
  quarantinedUseCases,
  quarantinedUseCasesIn,
  quarantineProblems,
  siteQuarantineProblems,
};
