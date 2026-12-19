// Every theme sets every token the contract reads; every colour token shows a colour in sRGB; each pair of
// colour tokens that meet on the page passes WCAG AA, as does the page's text
// on its veil and translucent content over the darkest and lightest parts
// of its texture. Its headings step down in size from the site's title
// to body text. The values are read from
// the page through the real cascade, so the test works with any stylesheet
// layout. Which tokens exist is read from the contract
// (theme-stylesheets.ts); a pair or size below that names a token the
// contract no longer has fails saying so, so the list here is updated rather
// than silently skipped.

import {
  converter,
  displayable,
  formatHex,
  parse,
  type Rgb,
  wcagContrast,
  wcagLuminance,
} from "culori";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { THEMES } from "@/shared/presentation/themes/themes.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import {
  colorTokens,
  themeSetTokens,
} from "../../support/themes/theme-stylesheets.ts";
import { applyTheme } from "./theme-test-kit.ts";

interface Pair {
  // The token in front: text, an icon, a border or the focus outline.
  readonly front: string;
  // The token behind it.
  readonly back: string;
  readonly minimum: number;
}

// WCAG AA: body text, and large text or the boundary of a control.
const TEXT_CONTRAST = 4.5;
const BOUNDARY_CONTRAST = 3;

const TEXT_SURFACES = [
  "background",
  "surface",
  "field",
  "navigation-surface",
  "trail-surface",
  "sidebar-surface",
  "secondary-surface",
];
function pairs(
  front: string,
  backs: readonly string[],
  minimum: number,
): Pair[] {
  return backs.map((back) => ({ front, back, minimum }));
}

const PAIRS: readonly Pair[] = [
  ...pairs("foreground", TEXT_SURFACES, TEXT_CONTRAST),
  ...pairs("muted", TEXT_SURFACES, TEXT_CONTRAST),
  ...pairs("danger", TEXT_SURFACES, TEXT_CONTRAST),
  ...pairs("experience-ink", TEXT_SURFACES, TEXT_CONTRAST),
  ...pairs("health-ink", TEXT_SURFACES, TEXT_CONTRAST),
  ...pairs("heal-ink", TEXT_SURFACES, TEXT_CONTRAST),
  ...pairs("primary", TEXT_SURFACES, TEXT_CONTRAST),
  ...pairs("action-ink", ["action-paper", ...TEXT_SURFACES], TEXT_CONTRAST),
  ...pairs("on-action", ["action-fill"], TEXT_CONTRAST),
  ...pairs("line", ["action-paper"], BOUNDARY_CONTRAST),
  ...pairs("focus", ["action-paper"], BOUNDARY_CONTRAST),
  ...pairs("on-primary", ["primary"], TEXT_CONTRAST),
  ...pairs("on-danger", ["danger"], TEXT_CONTRAST),
  ...pairs("on-accent", ["accent"], TEXT_CONTRAST),
  ...pairs("activity-on-color-0", ["activity-color-0"], TEXT_CONTRAST),
  ...pairs("activity-on-color-1", ["activity-color-1"], TEXT_CONTRAST),
  ...pairs("activity-on-color-2", ["activity-color-2"], TEXT_CONTRAST),
  // The highlighted item of a menu stands out from the menu.
  ...pairs("accent", ["surface"], BOUNDARY_CONTRAST),
  ...pairs("line", TEXT_SURFACES, BOUNDARY_CONTRAST),
  ...pairs("focus", TEXT_SURFACES, BOUNDARY_CONTRAST),
  ...pairs("label-ink", ["background", "field", "surface"], TEXT_CONTRAST),
  ...pairs("ring-ink", ["ring-disc"], TEXT_CONTRAST),
  ...pairs("experience-ink", ["ring-disc"], BOUNDARY_CONTRAST),
  // Seals and experience labels use gold text on header ink.
  ...pairs("header-gold", ["header-ink"], TEXT_CONTRAST),
  // The Badlands' monster cards: their text over the whole of the card's
  // paper, and a locked card's text on its paper.
  ...[
    "tarot-ink",
    "tarot-title",
    "tarot-badge",
    "tarot-label",
    "tarot-faded",
    "tarot-blood-ink",
  ].flatMap((front) =>
    pairs(
      front,
      ["tarot-paper", "tarot-paper-light", "tarot-paper-dark"],
      TEXT_CONTRAST,
    ),
  ),
  ...pairs("tarot-faded", ["tarot-locked-paper"], TEXT_CONTRAST),
  ...pairs("tarot-locked-badge", ["tarot-locked-paper"], BOUNDARY_CONTRAST),
  ...pairs("tarot-art-ink", ["tarot-paper"], BOUNDARY_CONTRAST),
  // A monster's art is a mask painted in monster-ink over its portrait, a
  // graphic rather than text, so it needs the boundary ratio at the glow
  // of the portrait and at its edge.
  ...pairs(
    "monster-ink",
    ["monster-portrait-glow", "monster-portrait-surface"],
    BOUNDARY_CONTRAST,
  ),
];

// The page's text and rules on the veil and translucent content fills.
const ON_TEXTURE: readonly Omit<Pair, "back">[] = [
  ...[
    "foreground",
    "muted",
    "accent",
    "danger",
    "experience-ink",
    "health-ink",
    "heal-ink",
    "primary",
    "action-ink",
    "label-ink",
    "rubric",
  ].map((front) => ({ front, minimum: TEXT_CONTRAST })),
  ...["line", "focus"].map((front) => ({
    front,
    minimum: BOUNDARY_CONTRAST,
  })),
];

// The image a background-image value paints, such as url("/a.webp").
const PAINT_URL = /url\("?(?<url>[^")]+)"?\)/u;

// Canvas image data: four bytes a pixel, red, green, blue and alpha, each
// from 0 to 255.
const BYTES_PER_PIXEL = 4;
const GREEN_BYTE = 1;
const BLUE_BYTE = 2;
const BYTE_MAX = 255;

const toRgb = converter("rgb");

// The heading sizes a theme sets, from the largest role to the smallest:
// the site's title, a page's heading and a section's heading. The site's
// title has a second size for wide screens, and a page's heading a smaller
// one for phones, below sm.
const SITE_TITLE = "site-title-size";
const WIDE_SITE_TITLE = "site-title-wide-size";
const PAGE_HEADING = "page-heading-size";
const PHONE_PAGE_HEADING = "page-heading-phone-size";
const SECTION_HEADING = "section-heading-size";
// The site panel's heading sits between page headings and body text.
const HEADER_TITLE = "header-title-size";

// A page's heading stands clearly above a section's heading: at least this
// many times its size.
const PAGE_OVER_SECTION_HEADING = 1.2;

const THIS_FILE = "theme-tokens.browser.test.tsx";
// The colour tokens: those the contract's colour utilities read, and the
// colour of shadows, which only the shadow tokens read.
const COLOR_TOKENS: readonly string[] = [
  ...colorTokens(),
  "shadow",
  "page-veil",
  "content-surface",
  "card-paper",
  "label-ink",
  "rubric",
  "ring-ink",
  "ring-disc",
  "monster-portrait-glow",
  "monster-portrait-surface",
];
const THEME_SET_TOKENS = themeSetTokens();

let probe: HTMLElement;

// The value the page gives --<token> under the applied theme, or "" if none.
function tokenValue(token: string): string {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(`--${token}`)
    .trim();
}

// The colour --<token> shows, as the browser computes it.
function color(token: string): string {
  if (!COLOR_TOKENS.includes(token)) {
    throw new Error(
      `--${token} is not one of the contract's colour tokens (${COLOR_TOKENS.join(", ")}); update the pairs in ${THIS_FILE}`,
    );
  }
  probe.style.backgroundColor = `var(--${token})`;
  return getComputedStyle(probe).backgroundColor;
}

// The size --<token> sets text to, in px.
function size(token: string): number {
  if (tokenValue(token) === "") {
    throw new Error(
      `--${token} is unset; if the contract renamed or dropped it, update the heading sizes in ${THIS_FILE}`,
    );
  }
  probe.style.fontSize = `var(--${token})`;
  return Number.parseFloat(getComputedStyle(probe).fontSize);
}

// Body text's size, in px: every heading is larger.
function bodySize(): number {
  probe.style.fontSize = "1rem";
  return Number.parseFloat(getComputedStyle(probe).fontSize);
}

// The pixel at byte offset `at` in canvas image data.
function pixelAt(data: Uint8ClampedArray, at: number): Rgb {
  return {
    mode: "rgb",
    r: (data[at] ?? 0) / BYTE_MAX,
    g: (data[at + GREEN_BYTE] ?? 0) / BYTE_MAX,
    b: (data[at + BLUE_BYTE] ?? 0) / BYTE_MAX,
  };
}

// The darkest and lightest pixels of the applied theme's page texture.
async function textureExtremes(): Promise<Rgb[]> {
  const { url } = PAINT_URL.exec(tokenValue("page-decoration"))?.groups ?? {};
  requireTestCondition(
    url !== undefined,
    "This theme's page decoration is not an image",
  );
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  requireTestCondition(context !== null, "The canvas has no 2D context");
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  let darkest = {
    pixel: pixelAt(data, 0),
    luminance: Number.POSITIVE_INFINITY,
  };
  let lightest = {
    pixel: pixelAt(data, 0),
    luminance: Number.NEGATIVE_INFINITY,
  };
  for (let at = 0; at < data.length; at += BYTES_PER_PIXEL) {
    const pixel = pixelAt(data, at);
    const luminance = wcagLuminance(pixel);
    if (luminance < darkest.luminance) {
      darkest = { pixel, luminance };
    }
    if (luminance > lightest.luminance) {
      lightest = { pixel, luminance };
    }
  }
  return [darkest.pixel, lightest.pixel];
}

function rgbColor(token: string): Rgb {
  const fill = toRgb(color(token));
  requireTestCondition(fill !== undefined, `--${token} is not a colour`);
  return fill;
}

// The colour an sRGB fill shows over the background behind it.
function paintOver(fill: Rgb, pixel: Rgb): Rgb {
  const { alpha = 1 } = fill;
  return {
    mode: "rgb",
    r: alpha * fill.r + (1 - alpha) * pixel.r,
    g: alpha * fill.g + (1 - alpha) * pixel.g,
    b: alpha * fill.b + (1 - alpha) * pixel.b,
  };
}

// Every colour token's colour under the applied theme, as hex.
function palette(): string[] {
  return COLOR_TOKENS.map((token) => formatHex(color(token)) ?? "");
}

describe("theme tokens", () => {
  beforeEach(() => {
    probe = document.createElement("div");
    document.body.append(probe);
  });

  afterEach(() => {
    probe.remove();
  });

  describe.each(THEMES)("the %s theme", (theme) => {
    beforeEach(() => {
      applyTheme(theme);
    });

    test("sets every token the contract reads", {
      tags: ["visual-pointer"],
    }, () => {
      expect(THEME_SET_TOKENS.length).toBeGreaterThan(0);
      expect(
        THEME_SET_TOKENS.filter((token) => tokenValue(token) === ""),
        "tokens the contract reads that this theme leaves unset",
      ).toStrictEqual([]);
    });

    test("sets every colour token to a colour in sRGB", {
      tags: ["visual-pointer"],
    }, () => {
      expect(COLOR_TOKENS.length).toBeGreaterThan(0);

      for (const token of COLOR_TOKENS) {
        expect(tokenValue(token), `--${token} is set`).not.toBe("");

        const value = color(token);

        expect(parse(value), `--${token}: ${value}`).toBeDefined();
        expect(displayable(value), `--${token} (${value}) is in sRGB`).toBe(
          true,
        );
      }
    });

    test("passes WCAG AA", { tags: ["visual-pointer"] }, () => {
      for (const { front, back, minimum } of PAIRS) {
        const ratio = wcagContrast(color(front), color(back));

        expect(ratio, `${front} on ${back}`).toBeGreaterThanOrEqual(minimum);
      }
    });

    test("keeps text and controls legible over the page texture", {
      tags: ["visual-pointer"],
    }, async () => {
      const veil = rgbColor("page-veil");
      const surface = rgbColor("content-surface");
      const paper = rgbColor("card-paper");
      const pixels = [...(await textureExtremes()), rgbColor("background")];

      for (const pixel of pixels) {
        const page = paintOver(veil, pixel);
        const content = paintOver(surface, page);
        const grounds = {
          page,
          content,
          card: paintOver(paper, page),
          nestedCard: paintOver(paper, content),
        };
        for (const [name, ground] of Object.entries(grounds)) {
          for (const { front, minimum } of ON_TEXTURE) {
            const ratio = wcagContrast(color(front), ground);

            expect(
              ratio,
              `${front} on ${name} (${formatHex(ground)})`,
            ).toBeGreaterThanOrEqual(minimum);
          }
        }
      }
    });

    test("orders heading sizes from the site's title to body text", {
      tags: ["visual-pointer"],
    }, () => {
      const site = size(SITE_TITLE);
      const page = size(PAGE_HEADING);
      const phone = size(PHONE_PAGE_HEADING);
      const section = size(SECTION_HEADING);
      const header = size(HEADER_TITLE);
      const body = bodySize();

      expect(size(WIDE_SITE_TITLE)).toBeGreaterThanOrEqual(site);
      expect(site).toBeGreaterThan(page);
      expect(page / section).toBeGreaterThanOrEqual(PAGE_OVER_SECTION_HEADING);
      expect(phone).toBeLessThanOrEqual(page);
      expect(phone / section).toBeGreaterThanOrEqual(PAGE_OVER_SECTION_HEADING);
      expect(section).toBeGreaterThan(body);
      expect(header).toBeLessThan(page);
      expect(header).toBeGreaterThan(body);
    });
  });

  test("keeps text sizes and border widths consistent across themes", {
    tags: ["visual-pointer"],
  }, () => {
    const sizes = THEMES.map((theme) => {
      applyTheme(theme);
      return [
        bodySize(),
        ...[
          SITE_TITLE,
          WIDE_SITE_TITLE,
          PAGE_HEADING,
          PHONE_PAGE_HEADING,
          SECTION_HEADING,
          HEADER_TITLE,
          "initial-size",
          "timer-phase-size",
          "timer-number-size",
          "timer-hours-size",
        ].map(size),
        ...[
          "line-width",
          "action-line-width",
          "frame-width",
          "frame-keyline",
          "rule-width",
        ].map(tokenValue),
      ];
    });
    for (const themeSizes of sizes) {
      expect(themeSizes).toStrictEqual(sizes[0]);
    }
  });

  test("gives each theme a palette of its own", {
    tags: ["visual-pointer"],
  }, () => {
    const palettes = THEMES.map((theme) => {
      applyTheme(theme);
      return { theme, colors: palette().join(" ") };
    });
    for (const [index, { theme, colors }] of palettes.entries()) {
      for (const other of palettes.slice(index + 1)) {
        expect(colors, `${theme} and ${other.theme} differ`).not.toBe(
          other.colors,
        );
      }
    }
  });
});
