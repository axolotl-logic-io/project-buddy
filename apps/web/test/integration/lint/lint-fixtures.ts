import { copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import ts from "typescript";
import { z } from "zod";
import {
  ensureScratchDirectory,
  scratchDirectory,
} from "../../support/scratch-directory.mts";
import { subprocesses } from "../../support/subprocess-test-kit.mts";

const APP = resolve(import.meta.dirname, "../../..");
const BIOME = resolve(APP, "../../node_modules/.bin/biome");
const CONFIG = z.object({
  plugins: z.array(z.union([z.string(), z.looseObject({ path: z.string() })])),
});
const REPORT = z.object({
  diagnostics: z.array(
    z.object({
      severity: z.literal("error"),
      category: z.literal("plugin"),
      message: z.string(),
      location: z.object({
        path: z.string(),
        start: z.object({ line: z.number() }),
      }),
    }),
  ),
});

type LintExample = readonly [source: string, message?: string];
interface LintFixture {
  readonly name: string;
  readonly rules: readonly [string, ...string[]];
  readonly samples: Readonly<Record<string, readonly LintExample[]>>;
}

function readPlugins(directory: string): z.infer<typeof CONFIG>["plugins"] {
  const configPath = join(directory, "biome.jsonc");
  const parsed = ts.parseConfigFileTextToJson(
    configPath,
    readFileSync(configPath, "utf8"),
  );
  const { error } = parsed;
  const config: unknown = parsed.config;
  if (error !== undefined) {
    throw new Error(ts.flattenDiagnosticMessageText(error.messageText, "\n"));
  }
  return CONFIG.parse(config).plugins;
}

function writeConfig(app: string, rules: readonly string[]): void {
  const configs = [APP, resolve(APP, "../..")].map((directory) => ({
    directory,
    plugins: readPlugins(directory),
  }));
  const selected = rules.map((rule) => {
    const path = `./lint/${rule}.grit`;
    for (const { directory, plugins } of configs) {
      for (const plugin of plugins) {
        if (
          plugin === path ||
          (typeof plugin !== "string" && plugin.path === path)
        ) {
          copyFileSync(join(directory, path), join(app, path));
          return plugin;
        }
      }
    }
    throw new Error(`No repository Biome config defines ${path}`);
  });
  writeFileSync(join(app, "biome.json"), JSON.stringify({ plugins: selected }));
}

function diagnosticMismatches(
  app: string,
  samples: LintFixture["samples"],
  diagnostics: z.infer<typeof REPORT>["diagnostics"],
): string[] {
  const mismatches: string[] = [];
  const remaining = new Set(diagnostics);
  const byFile = Map.groupBy(diagnostics, ({ location }) =>
    resolve(app, location.path),
  );
  for (const [file, examples] of Object.entries(samples)) {
    let line = 1;
    const inFile = byFile.get(join(app, file)) ?? [];
    for (const [source, message] of examples) {
      const firstLine = line;
      line += source.split("\n").length;
      const nextLine = line;
      const matches = inFile.filter(
        ({ location }) =>
          location.start.line >= firstLine && location.start.line < nextLine,
      );
      for (const match of matches) {
        remaining.delete(match);
      }
      const reported = matches.map((diagnostic) => diagnostic.message);
      const [actual] = reported;
      const unexpected = message === undefined && reported.length > 0;
      const missing =
        message !== undefined &&
        (reported.length !== 1 || actual?.includes(message) !== true);
      if (unexpected || missing) {
        mismatches.push(
          `${file}:${firstLine} expected ${message ?? "no diagnostic"}, received ${JSON.stringify(reported)}`,
        );
      }
    }
  }
  for (const { location, message } of remaining) {
    mismatches.push(
      `${location.path}:${location.start.line} unexpected diagnostic: ${message}`,
    );
  }
  return mismatches;
}

// Batch a rule's examples in one invocation and report mismatches against
// the plugin scopes from the site's Biome config.
async function checkLintFixture(
  { rules, samples }: Omit<LintFixture, "name">,
  signal: AbortSignal,
): Promise<string[]> {
  const fixture = scratchDirectory("grit-lint");
  try {
    const app = join(fixture, "apps/web");
    ensureScratchDirectory(join(app, "lint"));
    writeConfig(app, rules);
    const files = Object.keys(samples);
    for (const [file, examples] of Object.entries(samples)) {
      const path = join(app, file);
      ensureScratchDirectory(dirname(path));
      writeFileSync(path, examples.map(([source]) => source).join("\n"));
    }
    const { status, stderr, stdout } = await subprocesses().run(
      BIOME,
      [
        "lint",
        "--only=plugin",
        "--reporter=json",
        "--max-diagnostics=none",
        ...files,
      ],
      { cwd: app, allowFailure: true, signal },
    );
    if (status !== 0 && status !== 1) {
      throw new Error(
        `Biome exited with status ${status}: ${stderr || stdout}`,
      );
    }
    const { diagnostics } = REPORT.parse(JSON.parse(stdout));
    if (status !== Number(diagnostics.length > 0)) {
      throw new Error(
        `Biome status ${status} disagrees with its diagnostics: ${stderr || stdout}`,
      );
    }
    return diagnosticMismatches(app, samples, diagnostics);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
}

const ROOT = resolve(APP, "../..");
const RULE = join(ROOT, "lint/web-layers.mjs");
const ESLINT_TS = join(ROOT, "node_modules/typescript-eslint/dist/index.js");
const ESLINT = join(ROOT, "node_modules/.bin/eslint");
const ESLINT_REPORT = z.array(
  z.object({
    filePath: z.string(),
    messages: z.array(z.object({ message: z.string() })),
  }),
);

async function checkWebLayers(
  sources: Readonly<Record<string, string>>,
  signal: AbortSignal,
): Promise<Record<string, string[]>> {
  const fixture = scratchDirectory("web-layers");
  const sourceRoot = join(fixture, "src");
  try {
    for (const [file, contents] of Object.entries(sources)) {
      const target = join(sourceRoot, file);
      ensureScratchDirectory(dirname(target));
      writeFileSync(target, contents);
    }
    const config = join(fixture, "eslint.config.mjs");
    writeFileSync(
      config,
      `import { webLayerRule } from ${JSON.stringify(RULE)};
import tseslint from ${JSON.stringify(ESLINT_TS)};
export default [{
  files: ["**/*.{js,ts}"],
  languageOptions: { parser: tseslint.parser },
  plugins: { bounds: { rules: { layers: webLayerRule(${JSON.stringify(sourceRoot)}) } } },
  rules: { "bounds/layers": "error" },
}];`,
    );
    const { status, stdout, stderr } = await subprocesses().run(
      ESLINT,
      ["--config", config, "--format", "json", "src"],
      { cwd: fixture, allowFailure: true, signal },
    );
    if (status !== 0 && status !== 1) {
      throw new Error(`ESLint could not check module boundaries: ${stderr}`);
    }
    const results = ESLINT_REPORT.parse(JSON.parse(stdout));
    return Object.fromEntries(
      results
        .filter(({ messages }) => messages.length > 0)
        .map(({ filePath, messages }) => [
          filePath.slice(sourceRoot.length + 1),
          messages.map(({ message }) => message),
        ]),
    );
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
}

export { checkLintFixture, checkWebLayers, type LintExample, type LintFixture };
