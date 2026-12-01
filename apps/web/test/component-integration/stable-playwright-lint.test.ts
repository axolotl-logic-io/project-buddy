import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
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

test("Playwright lint redirects raw actions and reads to stable verbs", () => {
  const fixture = mkdtempSync(join(tmpdir(), "playwright-lint-"));
  try {
    const app = join(fixture, "apps/web");
    mkdirSync(join(app, "test/system"), { recursive: true });
    for (const file of CONFIG_FILES) {
      cpSync(join(ROOT, file), join(fixture, file), { recursive: true });
    }
    const examples: readonly (readonly [string, string?])[] = [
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
    const sample = "test/system/stable-reads.ts";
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
    expect(result.status, result.stderr).toBe(1);
    const { diagnostics } = REPORT.parse(JSON.parse(result.stdout));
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
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
