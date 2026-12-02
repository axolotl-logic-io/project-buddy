import { copyFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { scratchDirectory } from "../../support/scratch-directory.mts";
import { subprocesses } from "../../support/subprocess-test-kit.mts";

const BIOME = fileURLToPath(
  new URL("../../../../../node_modules/.bin/biome", import.meta.url),
);
const RULE = fileURLToPath(
  new URL("../../../lint/no-conditional-in-test.grit", import.meta.url),
);
const MESSAGE =
  /Split this into separate tests, pass cases as test data, or use a named and tested helper\./gu;

const FAILING = [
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

test("conditional test lint rejects branching in test callbacks and permits it in helpers", async ({
  signal,
  task,
}) => {
  const fixture = scratchDirectory("conditional-test-lint");
  try {
    await Promise.all([
      copyFile(RULE, join(fixture, "no-conditional-in-test.grit")),
      writeFile(
        join(fixture, "biome.json"),
        JSON.stringify({ plugins: ["./no-conditional-in-test.grit"] }),
      ),
      writeFile(join(fixture, "failing.test.ts"), FAILING.join("\n")),
      writeFile(join(fixture, "passing.test.ts"), PASSING),
    ]);
    const lint = subprocesses(task);
    const failing = await lint.run(
      BIOME,
      ["lint", "--only=plugin", "failing.test.ts"],
      { allowFailure: true, cwd: fixture, signal },
    );
    expect(failing.status).toBe(1);
    expect([...failing.stderr.matchAll(MESSAGE)]).toHaveLength(FAILING.length);
    const passing = await lint.run(
      BIOME,
      ["lint", "--only=plugin", "passing.test.ts"],
      { cwd: fixture, signal },
    );
    expect(passing.stderr).toBe("");
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
});
