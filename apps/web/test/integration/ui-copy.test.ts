import ts from "typescript";
import { describe, expect, test } from "vitest";

const COPY_MODULES = import.meta.glob<Record<string, unknown>>(
  "/src/shared/presentation/copy/*.ts",
  { eager: true },
);
const SPECS = import.meta.glob<string>(
  [
    "/test/**/*.spec.{ts,tsx}",
    "/test/**/*.browser.test.{ts,tsx}",
    "/test/lighthouse/pages.ts",
    "/test/support/parts/**/*.{ts,tsx}",
  ],
  { query: "?raw", import: "default", eager: true },
);

const PROPERTY_NAME = /^[$A-Z_a-z][$\w]*$/u;

const COPY_CALLS = {
  getByText: true,
  getByLabel: true,
  getByLabelText: true,
  getByPlaceholder: true,
  getByTitle: true,
  getByAltText: true,
  toHaveText: true,
  toContainText: true,
  toHaveTextContent: true,
  toMatchTextContent: true,
  toHaveAccessibleName: true,
  toHaveAccessibleDescription: true,
  toHaveTitle: true,
};

function collectCopy(
  value: unknown,
  path: string,
  names: Map<string, string[]>,
): void {
  if (typeof value === "string") {
    if (value.length > 0) {
      names.set(value, [...(names.get(value) ?? []), path]);
    }
  } else if (value !== null && typeof value === "object") {
    for (const [key, entry] of Object.entries(value)) {
      let member = `${path}[${JSON.stringify(key)}]`;
      if (PROPERTY_NAME.test(key)) {
        member = `${path}.${key}`;
      }
      collectCopy(entry, member, names);
    }
  }
}

function copyNames(): Map<string, string[]> {
  const names = new Map<string, string[]>();
  for (const module of Object.values(COPY_MODULES)) {
    for (const [key, copy] of Object.entries(module)) {
      if (key.endsWith("_COPY")) {
        collectCopy(copy, key, names);
      }
    }
  }
  return names;
}

// Check literal text used as UI copy. The same word can also be a domain
// value or a user's fixture text when it is outside a lookup or assertion.
function copyArguments(call: ts.CallExpression): readonly ts.Expression[] {
  const [first, second] = call.arguments;
  const { expression } = call;
  if (ts.isIdentifier(expression) && expression.text === "named") {
    if (second !== undefined) {
      return [second];
    }
    return [];
  }
  if (!ts.isPropertyAccessExpression(expression)) {
    return [];
  }
  if (Object.hasOwn(COPY_CALLS, expression.name.text) && first !== undefined) {
    return [first];
  }
  if (
    expression.name.text !== "getByRole" ||
    second === undefined ||
    !ts.isObjectLiteralExpression(second)
  ) {
    return [];
  }
  return second.properties.flatMap((property) => {
    if (
      ts.isPropertyAssignment(property) &&
      property.name.getText() === "name"
    ) {
      return [property.initializer];
    }
    return [];
  });
}

function literals(expression: ts.Expression): readonly ts.StringLiteralLike[] {
  if (ts.isStringLiteralLike(expression)) {
    return [expression];
  }
  if (ts.isArrayLiteralExpression(expression)) {
    return expression.elements.flatMap(literals);
  }
  if (
    ts.isCallExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === "containing"
  ) {
    return expression.arguments.flatMap(literals);
  }
  return [];
}

describe("UI copy", () => {
  test("test lookups and assertions reference product copy by name", () => {
    const names = copyNames();
    const diagnostics: string[] = [];
    for (const [file, source] of Object.entries(SPECS)) {
      const ast = ts.createSourceFile(
        file,
        source,
        ts.ScriptTarget.Latest,
        true,
      );
      function visit(node: ts.Node): void {
        if (ts.isCallExpression(node)) {
          for (const literal of copyArguments(node).flatMap(literals)) {
            const matches = names.get(literal.text);
            if (matches !== undefined) {
              const { line } = ast.getLineAndCharacterOfPosition(
                literal.getStart(ast),
              );
              diagnostics.push(
                `${file}:${line + 1}: replace ${JSON.stringify(literal.text)} with ${matches.join(" or ")}`,
              );
            }
          }
        }
        ts.forEachChild(node, visit);
      }
      visit(ast);
    }

    expect(diagnostics.join("\n")).toBe("");
  });
});
