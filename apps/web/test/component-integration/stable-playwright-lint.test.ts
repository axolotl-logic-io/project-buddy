import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { expect, test } from "vitest";
import { z } from "zod";

const ROOT = resolve(import.meta.dirname, "../../../..");
const CONFIG_FILES: readonly string[] = [
  ".gitignore",
  "biome.jsonc",
  "lint",
  "apps/web/biome.jsonc",
  "apps/web/lint",
];

function waitFor(method: string, argument = ""): string {
  return `page.${method}(${argument});`;
}

const REPORT = z.object({
  diagnostics: z.array(
    z.object({
      severity: z.literal("error"),
      category: z.literal("plugin"),
      message: z.string(),
      location: z.object({ start: z.object({ line: z.number() }) }),
    }),
  ),
});

type Example = readonly [source: string, replacement?: string];

function lintExamples(
  sample: string,
  examples: readonly Example[],
): ReturnType<typeof REPORT.parse> {
  const fixture = mkdtempSync(join(tmpdir(), "stable-lint-"));
  try {
    const app = join(fixture, "apps/web");
    mkdirSync(join(app, dirname(sample)), { recursive: true });
    for (const file of CONFIG_FILES) {
      cpSync(join(ROOT, file), join(fixture, file), { recursive: true });
    }
    writeFileSync(
      join(app, sample),
      examples.map(([source]) => source).join("\n"),
    );
    const result = spawnSync(
      join(ROOT, "node_modules/.bin/biome"),
      ["lint", "--only=plugin", "--reporter=json", sample],
      { cwd: app, encoding: "utf8", timeout: 10_000 },
    );
    if (result.error !== undefined) {
      throw result.error;
    }
    if (result.status !== 1) {
      throw new Error(
        `Expected lint errors in ${sample}. Biome exited with ${result.status}. ${result.stderr}`,
      );
    }
    return REPORT.parse(JSON.parse(result.stdout));
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
}

const PLAYWRIGHT_EXAMPLES: readonly Example[] = [
  ["control.boundingBox();", "boxOf"],
  ["control.isVisible();", "toBeVisible"],
  ["control.isHidden();", "toBeHidden"],
  [waitFor("waitForTimeout", "100"), "web-first assertion"],
  [waitFor("waitForLoadState"), "web-first assertion"],
  [waitFor("waitForSelector", '"h1"'), "web-first assertion"],
  [waitFor("waitForFunction", "() => true"), "waitForCondition"],
  ['page.emulateMedia({ reducedMotion: "reduce" });', "reduceMotion"],
  ['page.keyboard.press("Tab");', "tabForward"],
  ['page.keyboard.press("Tab", { delay: 2 });', "tabForward"],
  ["control.click();", "click"],
  ['page.keyboard.press("Escape");', "press"],
  ['page.emulateMedia({ colorScheme: "dark" });'],
  ["await click(control);"],
  ["await expect(control).toBeVisible();"],
];

const VITEST_EXAMPLES: readonly Example[] = [
  ["control.getBoundingClientRect();", "boxOf"],
  ["control?.getBoundingClientRect();", "boxOfNow"],
  ["await vi.waitFor(() => ready());", "waitForCondition"],
  ["await new Promise(requestAnimationFrame);", "nextRenderingUpdate"],
  ["window.requestAnimationFrame(frame);", "nextRenderingUpdate"],
  ["panel.getAnimations({ subtree: true });", "settled"],
  ["await document.fonts.ready;", "settled"],
  ["await userEvent.tab();", "tabForward"],
  ["await boxOf(control);"],
  ["boxOfNow(control);"],
  ["await expect.element(control).toBeVisible();"],
  ["await waitForCondition(name, painted, limit);"],
  ["await settled();"],
  ["await nextRenderingUpdate();"],
  ["animationsOf(panel);"],
  ["await tabForward();"],
];

function partExamples(runner: "browser" | "playwright"): readonly Example[] {
  const message = "stable browser or Playwright verbs";
  return [
    ['import { settle } from "../../stable/in-page.ts";', message],
    ['import "../../stable/in-page.ts";', message],
    ['const core = import("../../stable/in-page.ts");', message],
    [`import { settled } from "../../stable/${runner}.ts";`],
  ];
}

const EXAMPLES: readonly (readonly [string, readonly Example[]])[] = [
  ["test/system/stable-reads.ts", PLAYWRIGHT_EXAMPLES],
  ["test/component-integration/stable-reads.browser.test.tsx", VITEST_EXAMPLES],
  ["test/support/parts/sample/browser.ts", partExamples("browser")],
  ["test/support/parts/sample/playwright.ts", partExamples("playwright")],
];

test.each(EXAMPLES)("stable verbs lint applies to %s", (sample, examples) => {
  const { diagnostics } = lintExamples(sample, examples);
  const expected = examples.flatMap(([, verb], index) => {
    if (verb === undefined) {
      return [];
    }
    return [{ line: index + 1, verb }];
  });
  expect(diagnostics).toHaveLength(expected.length);
  for (const { line, verb } of expected) {
    const diagnostic = diagnostics.find(
      ({ location }) => location.start.line === line,
    );
    expect(diagnostic?.message, `line ${line}`).toContain(verb);
  }
});
