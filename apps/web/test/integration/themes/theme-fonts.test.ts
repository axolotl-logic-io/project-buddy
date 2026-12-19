/// <reference types="vite/client" />
// next/font needs each font's options as literals, so this reads
// theme-fonts.ts as text.

import { describe, expect, test } from "vitest";
import { THEMES } from "@/shared/presentation/themes/themes.ts";
import { themeReads } from "../../support/themes/theme-stylesheets.ts";

const { "./theme-fonts.ts": FONTS_SOURCE = "" } = import.meta.glob<string>(
  "./theme-fonts.ts",
  {
    base: "/src/shared/presentation/themes",
    query: "?raw",
    import: "default",
    eager: true,
  },
);

// Each font's options, as in `Nunito({ variable: "--typeface-nunito", ... })`.
const FONT_OPTIONS = /\(\{(?<options>[^}]*)\}\)/gu;
const TYPEFACE_VARIABLE = /variable: "--(?<name>typeface-[\w-]+)"/gu;
// The next/font modules theme-fonts.ts imports from.
const FONT_MODULE = /from "(?<module>next\/font\/[\w-]+)"/gu;
// Each font's file, as in `src: "./fonts/nunito/nunito-latin-wght-normal.woff2"`.
const FONT_SRC = /src: "(?<path>\.\/fonts\/[\w-]+\/[\w.-]+\.woff2)"/gu;

// The font files and licences in the repo; only the keys are used.
const FONT_FILES = new Set(
  Object.keys(
    import.meta.glob("./fonts/*/*.woff2", {
      base: "/src/shared/presentation/themes",
    }),
  ),
);
// The folders that hold a licence: the SIL Open Font License (OFL.txt), or
// another licence's text, such as Apache's LICENSE.txt.
const LICENCE_FOLDERS = new Set(
  Object.keys(
    import.meta.glob(["./fonts/*/OFL.txt", "./fonts/*/LICEN[CS]E*"], {
      base: "/src/shared/presentation/themes",
    }),
  ).map((path) => path.slice(0, path.lastIndexOf("/"))),
);

// The typeface variable a font's options set, or "" if none.
function typefaceVariable(options: string): string {
  const [name = ""] = [...options.matchAll(TYPEFACE_VARIABLE)].map(
    ({ groups: { name: variable = "" } = {} }) => variable,
  );
  return name;
}

// Each font in theme-fonts.ts: the typeface variable it sets and whether it
// preloads.
const FONTS = [...FONTS_SOURCE.matchAll(FONT_OPTIONS)].map(
  ({ groups: { options = "" } = {} }) => ({
    typeface: typefaceVariable(options),
    preloads: !options.includes("preload: false"),
  }),
);

describe("theme fonts", () => {
  test("no font preloads through next/font", () => {
    expect(FONTS.length).toBeGreaterThan(0);
    expect(FONTS.filter(({ typeface }) => typeface === "")).toStrictEqual([]);
    expect(FONTS.filter(({ preloads }) => preloads)).toStrictEqual([]);
  });

  test("every theme typeface has a font definition", () => {
    expect.hasAssertions();

    const defined = new Set(FONTS.map(({ typeface }) => typeface));
    for (const theme of THEMES) {
      const used = [...themeReads(theme)].filter((name) =>
        name.startsWith("typeface-"),
      );

      expect(used.filter((typeface) => !defined.has(typeface))).toStrictEqual(
        [],
      );
    }
  });

  test("every font is self-hosted with its licence beside it", () => {
    // next/font/local only: no font is fetched from Google Fonts at build time.
    expect(
      [...FONTS_SOURCE.matchAll(FONT_MODULE)].map(
        ({ groups: { module = "" } = {} }) => module,
      ),
    ).toStrictEqual(["next/font/local"]);

    const paths = [...FONTS_SOURCE.matchAll(FONT_SRC)].map(
      ({ groups: { path = "" } = {} }) => path,
    );

    expect(paths.length).toBeGreaterThan(0);
    expect(paths).toHaveLength(FONTS.length);
    expect(paths.filter((path) => !FONT_FILES.has(path))).toStrictEqual([]);

    const directories = paths.map((path) =>
      path.slice(0, path.lastIndexOf("/")),
    );

    expect(
      directories.filter((directory) => !LICENCE_FOLDERS.has(directory)),
    ).toStrictEqual([]);
  });
});
