/// <reference types="vite/client" />
// The token contract's shape, read from the CSS itself: themes.css loads
// every stylesheet in src/themes and each theme into the themes layer, and
// the contract's utilities read tokens rather than spelling out colours. The
// values each theme gives are checked in the browser, through the real
// cascade, by theme-tokens.browser.test.tsx.

import { describe, expect, test } from "vitest";
import { THEMES } from "@/shared/presentation/themes/themes.ts";
import {
  colorUtilities,
  THEME_STYLESHEET_NAMES,
  themeImports,
  themeSetTokens,
} from "../../support/themes/theme-stylesheets.ts";

// A utility's value that reads one token, such as "var(--surface)".
const TOKEN_READ = /^var\(--[\w-]+\)$/u;
const GLOBALS_CSS: string = Object.values(
  import.meta.glob<string>("/src/app/globals.css", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
).join("");

describe("themes.css", () => {
  test("loads every stylesheet in src/themes", () => {
    const imports = themeImports();

    expect(
      THEME_STYLESHEET_NAMES.filter(
        (name) => name !== "themes" && !imports.has(name),
      ),
      "stylesheets in src/themes that themes.css never imports",
    ).toStrictEqual([]);
  });

  test("imports each theme, and only those, into the themes layer", () => {
    expect(
      [...themeImports()]
        .filter(([, layer]) => layer === "themes")
        .map(([name]) => name),
    ).toStrictEqual(THEMES);
  });
});

describe("contract.css", () => {
  test("reads tokens that the themes set, including the palette", () => {
    expect(themeSetTokens()).toStrictEqual(
      expect.arrayContaining(["background", "surface", "foreground"]),
    );
  });

  test("gives every colour utility a token rather than a colour of its own", () => {
    const utilities = [...colorUtilities()];

    expect(utilities.length).toBeGreaterThan(0);
    expect(
      utilities.filter(([, value]) => !TOKEN_READ.test(value)),
      "colour utilities that don't read a single token with var(--token)",
    ).toStrictEqual([]);
  });
});

describe("globals.css", () => {
  test("names no specific themes", () => {
    expect(GLOBALS_CSS.length).toBeGreaterThan(0);
    expect(
      THEMES.filter((theme) => GLOBALS_CSS.includes(theme)),
      "theme names hardcoded in globals.css",
    ).toStrictEqual([]);
  });
});
