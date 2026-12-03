import { describe, expect, test } from "vitest";
import { checkLintFixture, type LintExample } from "./lint-fixtures.ts";

const MESSAGE =
  "Split this into separate tests, pass cases as test data, or use a named and tested helper.";

const FAILING = [
  'import { test as scenario } from "../support/playwright/fixtures.ts";\nscenario("alias", () => { if (ready) prepare(); });',
  'scenario("step alias", async () => { await scenario.step("prepare", () => { if (ready) prepare(); }); });',
  'test("conditional call", () => { const result = ready && prepare(); check(result); });',
  'test("if", () => { if (enabled) run(); });',
  'it("switch", function () { switch (mode) { case "off": turnOff(); break; } });',
  `test.each(["on"])("case", (value) =>
    value ? enable() : disable()
  );`,
  'test.for(["on"])("and", (value) => { value && enable(); });',
  'test.skipIf(offline)("or", () => ready || prepare());',
  'test("step", async () => { await test.step("coalesce", async () => { const value = cached ?? (await load()); check(value); }); });',
  `test.each\`
    value
    \${true}
  \`("tagged case", ({ value }) => {
    if (value) enable();
  });`,
];

const PASSING = `
function enabledName(enabled: boolean) {
  if (enabled) {
    return "on";
  }
  return "off";
}
test.each([{ enabled: false, name: "off" }])("label", ({ enabled, name }) => {
  expect(enabledName(enabled)).toBe(name);
});
test("values", () => {
  const label = name ?? "default";
  const selected = allowed && visible;
  const fallback = label || "unnamed";
  expect([selected, fallback]).toEqual([true, "default"]);
});
test("callback scopes", () => {
  function helper() {
    if (ready) return state;
    return undefined;
  }
  const lookup = () => {
    if (ready) return entry;
    return undefined;
  };
  register(helper, lookup);
});
test.beforeEach(() => {
  if (ready) reset();
});
`;

describe("no conditional in test", () => {
  test("conditional test lint rejects branching in test callbacks and permits it in helpers", async ({
    signal,
  }) => {
    await expect(
      checkLintFixture(
        {
          rules: ["no-conditional-in-test"],
          samples: {
            "test/failing.test.ts": FAILING.map(
              (source): LintExample => [source, MESSAGE],
            ),
            "test/passing.test.ts": [[PASSING]],
          },
        },
        signal,
      ),
    ).resolves.toStrictEqual([]);
  });
});
