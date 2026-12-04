import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, test } from "vitest";

const WEB = fileURLToPath(new URL("../../../../", import.meta.url));
const CALENDAR_DATE = /\b\d{4}-\d{2}-\d{2}(?:\b|T)/u;
const SQL_NOW = /\b(?:now\s*\(\)|current_(?:date|timestamp)\b)/iu;
const CLOCK_EXPRESSION = /\b(?:Date\s*\.|new\s+Date\s*\(|systemNow\b)/u;
const YEAR = /^(?:19|20|21)\d{2}$/u;
const PLAYWRIGHT = /\/test\/(?:acceptance|system)\//u;
const FIXTURE_DATE_FIELDS = new Set([
  "day",
  "localDate",
  "expiresAt",
  "syncStartedAt",
]);
const FIXTURE_TIME_FIELDS = new Set([
  ...FIXTURE_DATE_FIELDS,
  "checkedOffOn",
  "createdAt",
  "endedAt",
  "forgottenAt",
  "fledAt",
  "gainedAt",
  "healthSince",
  "joinedAt",
  "recordedAt",
  "recurringSince",
  "reportedAt",
  "startedAt",
  "updatedAt",
]);

function nameOf(node: ts.Node): string | undefined {
  if (ts.isIdentifier(node) || ts.isStringLiteral(node)) {
    return node.text;
  }
  if (ts.isPropertyAccessExpression(node)) {
    return node.name.text;
  }
  return undefined;
}

function dateMethod(node: ts.CallExpression, name: string): boolean {
  return (
    ts.isPropertyAccessExpression(node.expression) &&
    nameOf(node.expression.expression) === "Date" &&
    node.expression.name.text === name
  );
}

function fixedDate(node: ts.Node): boolean {
  if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
    return CALENDAR_DATE.test(node.text);
  }
  if (ts.isCallExpression(node) && dateMethod(node, "UTC")) {
    const [year] = node.arguments;
    return (
      year !== undefined && ts.isNumericLiteral(year) && YEAR.test(year.text)
    );
  }
  if (ts.isNewExpression(node) && nameOf(node.expression) === "Date") {
    const [year, month] = node.arguments ?? [];
    return (
      month !== undefined &&
      year !== undefined &&
      ts.isNumericLiteral(year) &&
      YEAR.test(year.text)
    );
  }
  return false;
}

function unstampedTime(node: ts.Node): boolean {
  if (ts.isNewExpression(node)) {
    return (
      nameOf(node.expression) === "Date" && (node.arguments?.length ?? 0) === 0
    );
  }
  if (ts.isCallExpression(node)) {
    return dateMethod(node, "now") || nameOf(node.expression) === "systemNow";
  }
  if (ts.isTaggedTemplateExpression(node) && nameOf(node.tag) === "sql") {
    return SQL_NOW.test(node.template.getText());
  }
  return false;
}

type Match = (node: ts.Node) => boolean;

// Follow local constants and shorthand fields when checking inputs at a boundary.
function contains(
  node: ts.Node | undefined,
  checker: ts.TypeChecker,
  match: Match,
  seen = new Set<ts.Node>(),
): boolean {
  if (node === undefined || seen.has(node)) {
    return false;
  }
  seen.add(node);
  if (match(node)) {
    return true;
  }
  if (ts.isIdentifier(node)) {
    const { parent } = node;
    let symbol = checker.getSymbolAtLocation(node);
    if (ts.isShorthandPropertyAssignment(parent)) {
      symbol = checker.getShorthandAssignmentValueSymbol(parent);
    }
    const declaration = symbol?.valueDeclaration;
    if (declaration !== undefined && ts.isVariableDeclaration(declaration)) {
      return contains(declaration.initializer, checker, match, seen);
    }
  }
  return (
    ts.forEachChild(node, (child) => contains(child, checker, match, seen)) ===
    true
  );
}

interface Boundary {
  readonly date: number;
  readonly clock?: number;
  readonly fields?: ReadonlySet<string>;
}

const DAY = new Set(["day"]);
const TALLY_DATE = new Set(["date"]);
const STREAK_DATE = new Set(["localDate"]);
const LIVE_INPUTS = new Map<string, Boundary>([
  // The retired command is the original regression for this rule.
  ["runCommand", { date: 2, clock: 3 }],
  ["saveQuickAdd", { date: 0, fields: DAY }],
  ["sendMessageAction", { date: 0, fields: DAY }],
  ["writeListContents", { date: 3, fields: DAY }],
  ["changeListItemAction", { date: 0, fields: DAY }],
  ["changeOutline", { date: 3 }],
  ["saveParagraph", { date: 3 }],
  ["readEssayTools", { date: 2 }],
  ["readQuestEssayWords", { date: 2 }],
  ["markTaskPeriodAction", { date: 0, fields: STREAK_DATE }],
  ["incrementTallyAction", { date: 0, fields: TALLY_DATE }],
  ["setTallyDayAction", { date: 0, fields: TALLY_DATE }],
  ["headerBreadcrumbs", { date: 1, clock: 2 }],
  ["publicBreadcrumbs", { date: 0, clock: 1 }],
]);

function fieldMatch(
  fields: ReadonlySet<string>,
  checker: ts.TypeChecker,
  match: Match,
): Match {
  return (node: ts.Node): boolean => {
    if (ts.isPropertyAssignment(node) && fields.has(nameOf(node.name) ?? "")) {
      return contains(node.initializer, checker, match);
    }
    if (ts.isShorthandPropertyAssignment(node) && fields.has(node.name.text)) {
      return contains(node.name, checker, match);
    }
    return false;
  };
}

function violations(file: ts.SourceFile, checker: ts.TypeChecker): string[] {
  const problems: string[] = [];
  const browser = PLAYWRIGHT.test(file.fileName);
  function report(node: ts.Node, reason: string): void {
    const { line } = file.getLineAndCharacterOfPosition(node.getStart(file));
    problems.push(`${file.fileName}:${line + 1} ${reason}`);
  }
  function visit(node: ts.Node): void {
    if (ts.isCallExpression(node)) {
      let name = nameOf(node.expression) ?? "";
      const declaration = checker.getSymbolAtLocation(node.expression)
        ?.declarations?.[0];
      if (declaration !== undefined && ts.isImportSpecifier(declaration)) {
        name = nameOf(declaration.propertyName ?? declaration.name) ?? name;
      }
      const boundary = LIVE_INPUTS.get(name);
      if (boundary !== undefined) {
        const { date, clock, fields } = boundary;
        let injected: ts.Expression | undefined;
        if (clock !== undefined) {
          injected = node.arguments[clock];
        }
        let match = fixedDate;
        if (fields !== undefined) {
          match = fieldMatch(fields, checker, fixedDate);
        }
        if (
          (injected === undefined || nameOf(injected) === "undefined") &&
          contains(node.arguments[date], checker, match)
        ) {
          report(node, `Derive the date passed to ${name} from its clock`);
        }
      }
      if (name === "set" || name === "values") {
        if (
          contains(
            node.arguments[0],
            checker,
            fieldMatch(FIXTURE_TIME_FIELDS, checker, unstampedTime),
          )
        ) {
          report(node, "Stamp fixtures with testDatabaseTime");
        }
        let fields = FIXTURE_DATE_FIELDS;
        if (browser) {
          fields = FIXTURE_TIME_FIELDS;
        }
        if (
          contains(
            node.arguments[0],
            checker,
            fieldMatch(fields, checker, fixedDate),
          )
        ) {
          report(node, "Derive live fixture dates from testDatabaseTime");
        }
      }
      if (
        browser &&
        (name === "fill" || name === "goto") &&
        contains(node.arguments[0], checker, fixedDate)
      ) {
        report(node, "Derive the browser input date from the site's clock");
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return problems;
}

const OPTIONS: ts.CompilerOptions = {
  noResolve: true,
  noLib: true,
  types: [],
  target: ts.ScriptTarget.ESNext,
};

describe("test clock", () => {
  test("live-clock test inputs and rows use the clock that reads them", () => {
    const roots = globSync("test/**/*.{ts,tsx,mts}", { cwd: WEB })
      .map((file) => `${WEB}${file}`)
      .filter((file) => {
        const source = readFileSync(file, "utf8");
        return (
          CALENDAR_DATE.test(source) ||
          CLOCK_EXPRESSION.test(source) ||
          SQL_NOW.test(source)
        );
      });
    const program = ts.createProgram(roots, OPTIONS);
    const checker = program.getTypeChecker();
    const problems = program
      .getSourceFiles()
      .flatMap((file) => violations(file, checker));

    expect(problems).toStrictEqual([]);
  });

  test("the clock guard rejects the expired Start Day fixture and a runner-stamped row", () => {
    const path = "/test-clock-sample.ts";
    const source = ts.createSourceFile(
      path,
      [
        'const day = "2026-11-14";',
        'runCommand(chat.id, "/start-day", day);',
        "db.update(listItems).set({ createdAt: new Date() });",
        'runCommand(chat.id, "/start-day", day, () => new Date("2026-11-15T12:00:00Z"));',
        'dayWords(day, "2026-11-15");',
        "db.update(listItems).set({ createdAt: await testDatabaseTime(-1) });",
        'const today = localDate(await testDatabaseTime(), "UTC");',
        "runCommand(chat, cmd, today);",
      ].join("\n"),
      ts.ScriptTarget.ESNext,
      true,
    );
    const host = ts.createCompilerHost(OPTIONS);
    host.getSourceFile = (name: string): ts.SourceFile | undefined => {
      if (name === path) {
        return source;
      }
      return undefined;
    };
    const program = ts.createProgram([path], OPTIONS, host);

    expect(violations(source, program.getTypeChecker())).toStrictEqual([
      `${path}:2 Derive the date passed to runCommand from its clock`,
      `${path}:3 Stamp fixtures with testDatabaseTime`,
    ]);
  });
});
