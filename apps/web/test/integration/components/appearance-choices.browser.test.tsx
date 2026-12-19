// Choosing a theme applies it immediately in Chromium, WebKit and
// Firefox.

import { appearanceChoicesFixture, appearanceChoices2Fixture } from "../../../stories/fixtures/components/appearance-choices.fixture.tsx";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import { commands, page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { SITE_COPY } from "@/shared/presentation/copy/site.ts";
import { THEME_COPY } from "@/shared/presentation/copy/theme.ts";
import {
  DEFAULT_THEME_ATTRIBUTES,
  THEME_ATTRIBUTE,
} from "@/shared/presentation/themes/theme-choice.ts";
import {
  DEFAULT_THEME,
  THEMES,
  type Theme,
} from "@/shared/presentation/themes/themes.ts";
import type { MaterialPixels } from "./appearance-material-test-kit.mts";
import {
  ALL_FONTS_LOADED,
  fontsLoaded,
  installThemeFonts,
  loadFonts,
} from "../themes/theme-fonts-test-kit.ts";
import {
  isDecorativeSwatch,
  swatchLabel,
  swatchMaterial,
} from "../../support/parts/appearance/browser.ts";
import {
  appliedTheme,
  choice,
  choose,
  closePanel,
  openPanel,
} from "../../support/parts/site-panel/browser.ts";
import {
  boxOfNow,
  LAPTOP_VIEWPORT,
  NARROWEST_VIEWPORT,
  PHONE_VIEWPORT,
  setViewport as resize,
  settled,
  waitForCondition,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

// Vitest's own viewport for browser tests, restored after each test.
const SWATCH_TARGET_PX = 44;
const COMPACT_ROW_MAX_WIDTH = 460;
// The first image a computed background-image shows, such as
// url("/textures/ivory-vellum.webp") among gradients.
// Chromium can round channels differently after focusing a masked swatch.
// Four steps out of 255 cover that rendering difference. A tint still fails.
const MATERIAL_CHANNEL_TOLERANCE = 4;
const PAINT_URL = /url\("(?<url>[^"]+)"\)/u;
// The colour tokens that tell the themes apart.
const PALETTE_TOKENS = ["background", "surface", "foreground", "primary"];

const VITEST_VIEWPORT = { width: 414, height: 896 } as const;

const siteTitle = page.getByRole(
  ...named("heading", SITE_COPY.name, { level: 1 }),
);

// The sign-in page's frame, under the header's site panel, as a signed-out
// visitor first meets them.
async function renderSignInPage(): Promise<void> {
  await render(
    appearanceChoicesFixture(),
  );
}

// The page's palette: the colours its main tokens show.
function palette(): string {
  const style = getComputedStyle(document.documentElement);
  return PALETTE_TOKENS.map((token) =>
    style.getPropertyValue(`--${token}`).trim(),
  ).join(" ");
}

// Which theme's palette the page shows, found by showing each one in
// turn through the real cascade and comparing; "unclear" if none or more than
// one matches.
function appliedColors(): Theme | "unclear" {
  const root = document.documentElement;
  const applied = palette();
  const chosen = root.getAttribute(THEME_ATTRIBUTE);
  const matches = THEMES.filter((candidate) => {
    root.setAttribute(THEME_ATTRIBUTE, candidate);
    return palette() === applied;
  });
  if (chosen === null) {
    root.removeAttribute(THEME_ATTRIBUTE);
  } else {
    root.setAttribute(THEME_ATTRIBUTE, chosen);
  }
  const [theme] = matches;
  if (matches.length !== 1 || theme === undefined) {
    return "unclear";
  }
  return theme;
}

// The page's texture, drawn behind the page.
function pageTexture(): string {
  return getComputedStyle(document.body).backgroundImage;
}

// The swatch's texture: the element inside its label that shows a
// background image. Ornament drawn over or around it may sit beside it.
function material(name: string): HTMLElement {
  const shown = swatchMaterial(
    choice(THEME_COPY.label, name).element(),
    PAINT_URL,
  );
  if (shown === undefined) {
    throw new Error(`The ${name} swatch shows no texture image`);
  }
  return shown;
}

// Waits for a computed background or mask image to decode.
async function decodePaint(backgroundImage: string): Promise<void> {
  const { url = "" } = PAINT_URL.exec(backgroundImage)?.groups ?? {};
  const image = new Image();
  image.src = url;
  await image.decode();
}

// How far a material's rendered pixels moved: the largest channel change,
// where it is, and how many pixels changed by more than the tolerance and
// the box around them, so a failure tells an edge from the whole swatch.
interface MaterialChange {
  readonly largest: number;
  readonly at: string;
  readonly changedPixels: number;
  readonly changedBox: string;
}

// Compare rendered pixels and dimensions so meaningful tints or geometry changes fail.
function materialChange(
  previous: MaterialPixels,
  next: MaterialPixels,
): MaterialChange {
  if (
    next.width !== previous.width ||
    next.height !== previous.height ||
    next.channels.length !== previous.channels.length
  ) {
    return {
      largest: Number.POSITIVE_INFINITY,
      at: `size ${previous.width}x${previous.height} became ${next.width}x${next.height}`,
      changedPixels: next.positions.length,
      changedBox: "the whole material",
    };
  }
  const channelsPerPixel = next.channels.length / next.positions.length;
  let largest = 0;
  let largestAt = 0;
  let changedPixels = 0;
  const box = { left: next.width, top: next.height, right: -1, bottom: -1 };
  for (const [pixel, position] of next.positions.entries()) {
    let change = 0;
    for (let channel = 0; channel < channelsPerPixel; channel += 1) {
      const index = pixel * channelsPerPixel + channel;
      change = Math.max(
        change,
        Math.abs((next.channels[index] ?? 0) - (previous.channels[index] ?? 0)),
      );
    }
    if (change > largest) {
      largest = change;
      largestAt = position;
    }
    if (change > MATERIAL_CHANNEL_TOLERANCE) {
      changedPixels += 1;
      const x = position % next.width;
      const y = Math.floor(position / next.width);
      box.left = Math.min(box.left, x);
      box.top = Math.min(box.top, y);
      box.right = Math.max(box.right, x);
      box.bottom = Math.max(box.bottom, y);
    }
  }
  let changedBox = "none";
  if (changedPixels > 0) {
    changedBox = `x ${box.left}-${box.right}, y ${box.top}-${box.bottom} of ${next.width}x${next.height}`;
  }
  return {
    largest,
    at: `x ${largestAt % next.width}, y ${Math.floor(largestAt / next.width)}`,
    changedPixels,
    changedBox,
  };
}

// How long a fresh swatch's ornaments take to paint in WebKit. Each layer's
// mask image loads on its own after the swatch first paints, and nothing
// signals when it's drawn. Under parallel load in Linux WebKit they showed
// within 500 ms of the first capture. This allows 10 times that, under the
// browser test timeout.
const ORNAMENT_PAINT_TIMEOUT_MS = 5000;
type OrnamentLayer = "::before" | "::after";

// A style that hides the given ornament layers on every swatch.
function hiddenLayers(layers: readonly OrnamentLayer[]): string {
  return layers
    .map((layer) => `.theme-swatch${layer} { visibility: hidden; }`)
    .join("\n");
}

// Waits until every swatch draws both ornament layers. A layer counts as
// drawn once showing it alone changes each swatch from its bare texture.
async function ornamentsPainted(selectors: readonly string[]): Promise<void> {
  const hide = document.createElement("style");
  document.head.append(hide);
  try {
    hide.textContent = hiddenLayers(["::before", "::after"]);
    const bare = await commands.materialPixels(selectors);
    // Whether every swatch, with `hidden` hidden, still differs from its
    // bare texture: whether it draws its other ornament layer.
    async function drawsWithout(hidden: OrnamentLayer): Promise<boolean> {
      hide.textContent = hiddenLayers([hidden]);
      const drawn = await commands.materialPixels(selectors);
      return drawn.every((pixels, index) => {
        const plain = bare[index];
        return (
          plain !== undefined &&
          materialChange(plain, pixels).largest > MATERIAL_CHANNEL_TOLERANCE
        );
      });
    }
    await waitForCondition(
      "Both ornament layers on every swatch",
      async () => {
        const before = await drawsWithout("::after");
        const after = await drawsWithout("::before");
        return before && after;
      },
      ORNAMENT_PAINT_TIMEOUT_MS,
    );
  } finally {
    hide.remove();
  }
}

// Where name's material changed, for a failure message.
function changeMessage(name: string, change: MaterialChange): string {
  return `${name}'s material changed by ${change.largest} at ${change.at}; ${change.changedPixels} pixels changed, in ${change.changedBox}`;
}

// How many lines of text an element takes: its height over its line height,
// to the nearest line.
function lineCount(element: Element): number {
  return Math.round(
    boxOfNow(element).height /
      Number.parseFloat(getComputedStyle(element).lineHeight),
  );
}

describe("appearance choices", () => {
  beforeAll(async () => {
    await commands.serveAppearancePreference();
    installThemeFonts();
  });

  beforeEach(async () => {
    for (const [name, value] of Object.entries(DEFAULT_THEME_ATTRIBUTES)) {
      document.documentElement.setAttribute(name, value);
    }
    await renderSignInPage();
  });

  afterEach(async () => {
    try {
      if ("cookieStore" in globalThis) {
        await globalThis.cookieStore.delete("theme");
      }
    } finally {
      await commands.emulateColorScheme("light");
      await resize(VITEST_VIEWPORT);
    }
  });

  describe("use_case_choose_theme", () => {
    test("offers only the three named texture swatches", {
      tags: ["discoverability"],
    }, async () => {
      await openPanel();

      expect(page.getByRole("dialog").getByRole("radio").all()).toHaveLength(
        THEMES.length,
      );
      expect(appliedColors()).toBe(DEFAULT_THEME);

      await Promise.all(
        THEMES.map(async (theme) => {
          await expect
            .element(choice(THEME_COPY.label, THEME_COPY.themes[theme]))
            .toBeInTheDocument();
        }),
      );
      await Promise.all(
        ["Light", "Dark", "System"].map(async (name) => {
          await expect
            .element(page.getByRole(...named("radio", name)))
            .not.toBeInTheDocument();
        }),
      );
    });

    test.each(THEMES)(
      "%s has a tooltip with no caption or content over the texture",
      { tags: ["visual-pointer"] },
      async (theme) => {
        await openPanel();
        const radio = choice(THEME_COPY.label, THEME_COPY.themes[theme]);
        const label = swatchLabel(radio.element());
        // The texture carries no caption, and whatever the swatch draws besides
        // its radio and tooltip, such as ornament, is hidden from assistive
        // technology, so the radio's name is all it announces.
        const texture = material(THEME_COPY.themes[theme]);

        expect(texture).toHaveProperty("textContent", "");
        expect(isDecorativeSwatch(texture)).toBe(true);

        const tooltip = page.getByRole(
          ...named("tooltip", THEME_COPY.themes[theme]),
        );

        await expect.element(tooltip).not.toBeInTheDocument();

        await radio.hover();

        await expect.element(tooltip).toBeVisible();

        await tooltip.hover();

        await expect.element(tooltip).toBeVisible();

        await userEvent.keyboard("{Escape}");

        await expect.element(tooltip).not.toBeInTheDocument();

        await page.getByText(THEME_COPY.label, { exact: true }).hover();
        await radio.hover();

        await expect.element(tooltip).toBeVisible();

        await page.getByText(THEME_COPY.label, { exact: true }).hover();

        await expect.element(tooltip).not.toBeInTheDocument();
        expect(label).toHaveProperty("textContent", THEME_COPY.themes[theme]);
      },
    );

    test("dismisses a focused name on Escape without changing the choice or closing the panel", {
      tags: ["keyboard-focus"],
    }, async () => {
      await openPanel();
      await choose(THEME_COPY.label, THEME_COPY.themes["espresso-leather"]);
      const radio = choice(
        THEME_COPY.label,
        THEME_COPY.themes["espresso-leather"],
      );
      const tooltip = page.getByRole(
        ...named("tooltip", THEME_COPY.themes["espresso-leather"]),
      );

      await expect.element(tooltip).toBeVisible();

      await userEvent.keyboard("{Escape}");

      await expect.element(tooltip).not.toBeInTheDocument();
      await expect.element(radio).toHaveFocus();
      await expect.element(radio).toBeChecked();
      await expect.element(page.getByRole("dialog")).toBeVisible();

      await userEvent.keyboard("{ArrowLeft}");

      await expect
        .element(
          page.getByRole(...named("tooltip", THEME_COPY.themes["soot-brass"])),
        )
        .toBeVisible();
    });

    test.each([LAPTOP_VIEWPORT, NARROWEST_VIEWPORT])(
      "keeps compact swatches and tooltips clear of the legend in Settings at $width px",
      { tags: ["visual-pointer"] },
      async (viewport) => {
        await resize(viewport);
        await render(appearanceChoices2Fixture());
        const group = page.getByRole(...named("group", THEME_COPY.label));
        const first = group.getByRole(
          ...named("radio", THEME_COPY.themes["ivory-vellum"]),
        );
        const last = group.getByRole(
          ...named("radio", THEME_COPY.themes["espresso-leather"]),
        );
        await settled();
        const rowWidth = boxOfNow(last).right - boxOfNow(first).left;

        expect(rowWidth).toBeLessThanOrEqual(COMPACT_ROW_MAX_WIDTH);

        await first.hover();
        const tooltip = page.getByRole(
          ...named("tooltip", THEME_COPY.themes["ivory-vellum"]),
        );
        await settled();

        await expect.element(tooltip).toBeVisible();

        const legend = group.getByText(THEME_COPY.label, { exact: true });

        expect(boxOfNow(tooltip).top).toBeGreaterThanOrEqual(
          boxOfNow(legend).bottom,
        );
      },
    );

    test.each(THEMES)(
      "%s tooltip never tints the rendered material",
      { tags: ["visual-pointer"] },
      async (theme) => {
        await render(appearanceChoices2Fixture());
        const radio = choice(THEME_COPY.label, THEME_COPY.themes[theme]);
        await radio.click();
        await page.getByRole(...named("heading", SITE_COPY.name)).hover();
        await userEvent.keyboard("{Escape}");
        const texture = material(THEME_COPY.themes[theme]);
        await decodePaint(getComputedStyle(texture).backgroundImage);
        const { selector } = page.elementLocator(texture);
        await ornamentsPainted([selector]);
        const [uncovered] = await commands.materialPixels([selector]);
        await radio.hover();

        await expect
          .element(
            page.getByRole(...named("tooltip", THEME_COPY.themes[theme])),
          )
          .toBeVisible();

        const [covered] = await commands.materialPixels([selector]);
        requireTestCondition(
          uncovered !== undefined && covered !== undefined,
          "The swatch disappeared while showing its tooltip",
        );
        const change = materialChange(uncovered, covered);

        expect(
          change.largest,
          changeMessage(THEME_COPY.themes[theme], change),
        ).toBeLessThanOrEqual(MATERIAL_CHANNEL_TOLERANCE);
      },
    );

    test.each(
      THEMES.flatMap((theme) => [
        {
          theme,
          surface: "Settings",
          show: async (): Promise<void> => {
            await render(appearanceChoices2Fixture());
          },
        },
        { theme, surface: "site panel", show: openPanel },
      ]),
    )(
      "$theme keeps every material unchanged in $surface",
      { tags: ["visual-pointer"] },
      async ({ theme, show }) => {
        await show();
        const materials = THEMES.map((swatchTheme) =>
          material(THEME_COPY.themes[swatchTheme]),
        );
        await Promise.all(
          materials.map((texture) =>
            decodePaint(getComputedStyle(texture).backgroundImage),
          ),
        );
        const selectors = materials.map(
          (texture) => page.elementLocator(texture).selector,
        );
        await ornamentsPainted(selectors);
        const before = await commands.materialPixels(selectors);
        await choose(THEME_COPY.label, THEME_COPY.themes[theme]);
        await userEvent.keyboard("{Escape}");
        const after = await commands.materialPixels(selectors);
        for (const [index, swatchTheme] of THEMES.entries()) {
          const previous = before[index];
          const next = after[index];
          requireTestCondition(
            previous !== undefined && next !== undefined,
            "A swatch disappeared after changing theme",
          );
          const change = materialChange(previous, next);

          expect(
            change.largest,
            changeMessage(THEME_COPY.themes[swatchTheme], change),
          ).toBeLessThanOrEqual(MATERIAL_CHANNEL_TOLERANCE);
        }
      },
    );

    test("choosing Espresso Leather applies it at once", async () => {
      expect.hasAssertions();

      await openPanel();
      await choose(THEME_COPY.label, THEME_COPY.themes["espresso-leather"]);
      await closePanel();

      expect(appliedTheme()).toBe("espresso-leather");
      expect(appliedColors()).toBe("espresso-leather");
    });

    test.each(THEMES)(
      "%s applies, saves and ignores operating system changes",
      async (theme) => {
        await openPanel();
        await choose(THEME_COPY.label, THEME_COPY.themes["espresso-leather"]);
        await choose(THEME_COPY.label, THEME_COPY.themes[theme]);

        expect(appliedTheme()).toBe(theme);
        await expect
          .poll(() => document.cookie.split("; "))
          .toContain(`theme=${theme}`);
        expect(appliedColors()).toBe(theme);

        const texture = pageTexture();

        expect(texture, "the page shows a texture image").toMatch(PAINT_URL);

        await decodePaint(texture);
        await commands.emulateColorScheme("dark");

        expect(pageTexture()).toBe(texture);

        await commands.emulateColorScheme("light");

        expect(pageTexture()).toBe(texture);

        await closePanel();
      },
    );

    test("arrow keys choose the next swatch with visible focus", {
      tags: ["keyboard-focus"],
    }, async () => {
      await openPanel();
      const first = choice(
        THEME_COPY.label,
        THEME_COPY.themes["ivory-vellum"],
      ).element();
      requireTestCondition(
        first instanceof HTMLInputElement,
        "The swatch has no native radio",
      );
      await userEvent.keyboard("{Shift}");
      first.focus();
      await userEvent.keyboard("{ArrowRight}");

      await expect
        .element(choice(THEME_COPY.label, THEME_COPY.themes["soot-brass"]))
        .toBeChecked();
      expect(appliedTheme()).toBe("soot-brass");

      const label = swatchLabel(document.activeElement);

      await expect
        .poll(() => getComputedStyle(label).outlineStyle)
        .toBe("dashed");
    });

    test.each([NARROWEST_VIEWPORT, PHONE_VIEWPORT])(
      "the swatches fit at $width px with 44 px targets",
      { tags: ["visual-pointer"] },
      async (viewport) => {
        await resize(viewport);
        await openPanel();
        const dialog = page.getByRole("dialog").element();
        const innerEdge =
          boxOfNow(dialog).left + dialog.clientLeft + dialog.clientWidth;

        for (const theme of THEMES) {
          const radio = choice(
            THEME_COPY.label,
            THEME_COPY.themes[theme],
          ).element();
          const { width: targetWidth, height, right } = boxOfNow(radio);

          expect(
            right,
            `the ${theme} swatch is inside the panel`,
          ).toBeLessThanOrEqual(innerEdge);
          expect(targetWidth).toBeGreaterThanOrEqual(SWATCH_TARGET_PX);
          expect(height).toBeGreaterThanOrEqual(SWATCH_TARGET_PX);
        }
      },
    );

    test.for(THEMES)(
      "the %s theme: its own fonts, and the site's name on one line, wide and on a phone",
      {
        tags: ["visual-pointer"],
      },
      async (theme) => {
        await openPanel();
        await choose(THEME_COPY.label, THEME_COPY.themes[theme]);
        await closePanel();

        expect(appliedTheme()).toBe(theme);

        await expect(fontsLoaded()).resolves.toStrictEqual(ALL_FONTS_LOADED);

        await loadFonts();

        await resize(LAPTOP_VIEWPORT);

        expect(lineCount(siteTitle.element()), "wide").toBe(1);

        await resize(PHONE_VIEWPORT);

        expect(lineCount(siteTitle.element()), "on a phone").toBe(1);
      },
    );
  });
});
