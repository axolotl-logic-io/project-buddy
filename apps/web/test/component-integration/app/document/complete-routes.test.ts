// Every streamed page has a complete page at /document and the same address
// below it, which a browser without scripting is served instead. A complete
// route file shares the streamed route's component and declares the same
// metadata and route segment config, which Next reads from the route file.
import { describe, expect, test } from "vitest";

// The site's route tree, by path from the site's folder.
const SOURCES = import.meta.glob<string>("/src/app/**/*.{ts,tsx}", {
  query: "?raw",
  import: "default",
  eager: true,
});
const STREAMED = "(stream)/(site)";
const COMPLETE = "document";
// The complete pages' own root layout, which renders the site's layout and
// header in place of the streamed slots.
const COMPLETE_ROOT_LAYOUT = "layout.tsx";
// Both quest pages render the same content. The streamed route has a
// separate loading file, which Next replaces when the content arrives.
const QUEST_PAGE = "(workspace)/quests/[questId]/(overview)/page.tsx";
const QUEST_CONTENT = "(workspace)/quests/[questId]/(overview)/quest-page.tsx";
const QUEST_CONTENT_FROM_PAGE = "./quest-page.tsx";
const ROUTE_FILE =
  /(?:^|\/)(?:page|layout|error|not-found|loading|template|default|route)\.tsx?$/u;
const LOADING_FILE = /(?:^|\/)loading\.tsx?$/u;
// A route file in a folder below the streamed pages' layout, outside its
// slots: the addresses the complete pages share.
const SHARED_ADDRESS = /^[^@/][^/]*\//u;
const DEFAULT_IMPORT = /^import (?<local>\w+) from "(?<source>[^"]+)";$/gmu;
const NAMED_IMPORT = /^import \{ (?<local>\w+) \} from "(?<source>[^"]+)";$/gmu;
const EXPORTED_DECLARATION =
  /^export (?:async )?(?:function|const) (?<name>\w+)/gmu;
const EXPORTED_LIST = /^export \{(?<names>[^}]+)\};$/gmu;
const DEFAULT_EXPORT = /^export default /mu;
const CONSTANT =
  /^(?:export )?const (?<name>\w+)(?<value>[^=]*= [\s\S]*?;)$/gmu;
const WHITESPACE = /\s+/gu;

function byText(a: string, b: string): number {
  return a.localeCompare(b);
}

function sourcePath(directory: string, file: string): string {
  return `/src/app/${directory}/${file}`;
}

// The route files in a folder of src/app, by path from it.
function routeFiles(directory: string): string[] {
  const prefix = sourcePath(directory, "");
  return Object.keys(SOURCES)
    .filter((path) => path.startsWith(prefix))
    .map((path) => path.slice(prefix.length))
    .filter((file) => ROUTE_FILE.test(file))
    .sort(byText);
}

function streamedRouteFiles(): string[] {
  // Complete pages wait for their content, so a streamed loading file
  // must never have a counterpart there.
  return routeFiles(STREAMED).filter(
    (file) => SHARED_ADDRESS.test(file) && !LOADING_FILE.test(file),
  );
}

function exportedNames(source: string): string[] {
  const names = [
    ...[...source.matchAll(EXPORTED_DECLARATION)].map(({ groups }) => {
      const { name = "" } = groups ?? {};
      return name;
    }),
    ...[...source.matchAll(EXPORTED_LIST)].flatMap(({ groups }) => {
      const { names: list = "" } = groups ?? {};
      return list.split(",").map((name) => name.trim());
    }),
  ];
  if (DEFAULT_EXPORT.test(source)) {
    names.push("default");
  }
  return names.sort(byText);
}

// The exported constants, such as metadata and segment config, by name.
function exportedConstants(source: string): Record<string, string> {
  const exported = new Set(exportedNames(source));
  const constants: Record<string, string> = {};
  for (const { groups } of source.matchAll(CONSTANT)) {
    const { name = "", value = "" } = groups ?? {};
    if (exported.has(name)) {
      constants[name] = value.replaceAll(WHITESPACE, " ");
    }
  }
  return constants;
}

// The component the file imports from the module.
function componentImport(
  source: string,
  module: string,
  pattern: RegExp = DEFAULT_IMPORT,
): string | undefined {
  for (const { groups } of source.matchAll(pattern)) {
    const { local, source: imported } = groups ?? {};
    if (imported === module) {
      return local;
    }
  }
  return undefined;
}

function read(directory: string, file: string): string {
  return SOURCES[sourcePath(directory, file)] ?? "";
}

describe("the complete pages", () => {
  test("share the streamed route files and have no loading files", () => {
    const complete = routeFiles(COMPLETE).filter(
      (file) => file !== COMPLETE_ROOT_LAYOUT,
    );

    expect(complete).toStrictEqual(streamedRouteFiles());
  });

  const routeCases = streamedRouteFiles().map((file) => {
    if (file === QUEST_PAGE) {
      return {
        file,
        componentFile: QUEST_CONTENT,
        importPattern: NAMED_IMPORT,
      };
    }
    return { file, componentFile: file, importPattern: DEFAULT_IMPORT };
  });

  test.each(routeCases)(
    "$file shares the streamed route's component and exports",
    ({ file, componentFile, importPattern }) => {
      const streamed = read(STREAMED, file);
      const complete = read(COMPLETE, file);
      const component = componentImport(
        complete,
        `@/app/${STREAMED}/${componentFile}`,
        importPattern,
      );

      expect.assert(
        component !== undefined,
        "Expected a shared component import",
      );
      expect(complete).toContain(`return <${component} `);
      expect(exportedNames(complete)).toStrictEqual(exportedNames(streamed));
      expect(exportedConstants(complete)).toStrictEqual(
        exportedConstants(streamed),
      );
      expect(complete.startsWith('"use client";')).toBe(
        streamed.startsWith('"use client";'),
      );
    },
  );

  test("the streamed quest page renders the shared quest content", () => {
    const streamed = read(STREAMED, QUEST_PAGE);
    const component = componentImport(
      streamed,
      QUEST_CONTENT_FROM_PAGE,
      NAMED_IMPORT,
    );

    expect.assert(
      component !== undefined,
      "Expected a shared component import",
    );
    expect(streamed).toContain(`<${component} `);
  });
});
