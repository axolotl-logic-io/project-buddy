// Choosing an appearance applies it immediately in Chromium and WebKit.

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
import { SignInPanel } from "@/app/(stream)/(site)/login/sign-in-panel.tsx";
import { AppearanceChoices } from "@/components/appearance-choices.tsx";
import { SitePanel } from "@/components/site-panel.tsx";
import {
  DEFAULT_THEME_ATTRIBUTES,
  MODE_ATTRIBUTE,
} from "@/themes/theme-choice.ts";
import {
  DEFAULT_THEME_CHOICE,
  THEME_IDS,
  THEME_MODES,
  type ThemeMode,
} from "@/themes/themes.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { THEME_COPY } from "@/ui/copy/theme.ts";
import {
  isDecorativeSwatch,
  swatchLabel,
  swatchMaterial,
} from "../../support/parts/appearance/browser.ts";
import {
  appliedChoice,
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
import {
  ALL_FONTS_LOADED,
  fontsLoaded,
  installThemeFonts,
  loadFonts,
} from "../themes/theme-fonts-test-kit.ts";
import type { MaterialPixels } from "./appearance-material-test-kit.mts";

// Vitest's own viewport for browser tests, restored after each test.
const MODE_COUNT = 3;
const SWATCH_TARGET_PX = 44;
const COMPACT_ROW_MAX_WIDTH = 460;
// The first image a computed background-image shows, such as
// url("/textures/ivory-vellum.webp") among gradients.
// Chromium can round channels differently after focusing a masked swatch.
// Four steps out of 255 cover that rendering difference. A tint still fails.
const MATERIAL_CHANNEL_TOLERANCE = 4;
const PAINT_URL = /url\("(?<url>[^"]+)"\)/u;
// The colour tokens that tell the appearances apart.
const PALETTE_TOKENS = ["background", "surface", "foreground", "primary"];

const VITEST_VIEWPORT = { width: 414, height: 896 } as const;

const siteTitle = page.getByRole(
  ...named("heading", SITE_COPY.name, { level: 1 }),
);

// The sign-in page's frame, under the header's site panel, as a signed-out
// visitor first meets them.
async function renderSignInPage(): Promise<void> {
  await render(
    <>
      <SitePanel links={null} />
      <SignInPanel intro={SITE_COPY.name}>{null}</SignInPanel>
    </>,
  );
}

// The page's palette: the colours its main tokens show.
function palette(): string {
  const style = getComputedStyle(document.documentElement);
  return PALETTE_TOKENS.map((token) =>
    style.getPropertyValue(`--${token}`).trim(),
  ).join(" ");
}

// Which appearance's palette the page shows, found by showing each one in
// turn through the real cascade and comparing; "unclear" if none or more than
// one matches.
function appliedColors(): ThemeMode | "unclear" {
  const root = document.documentElement;
  const applied = palette();
  const chosen = root.getAttribute(MODE_ATTRIBUTE);
  const matches = THEME_MODES.filter((candidate) => {
    root.setAttribute(MODE_ATTRIBUTE, candidate);
    return palette() === applied;
  });
  if (chosen === null) {
    root.removeAttribute(MODE_ATTRIBUTE);
  } else {
    root.setAttribute(MODE_ATTRIBUTE, chosen);
  }
  const [mode] = matches;
  if (matches.length !== 1 || mode === undefined) {
    return "unclear";
  }
  return mode;
}

// The page's texture, drawn on a still layer behind the page.
function pageTexture(): string {
  return getComputedStyle(document.body, "::before").backgroundImage;
}

// The swatch's texture: the element inside its label that shows a
// background image. Ornament drawn over or around it may sit beside it.
function material(name: string): HTMLElement {
  const shown = swatchMaterial(
    choice(THEME_COPY.modeLabel, name).element(),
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
      at: `size ${previous.width.toString(10)}x${previous.height.toString(10)} became ${next.width.toString(10)}x${next.height.toString(10)}`,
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
    changedBox = `x ${box.left.toString(10)}-${box.right.toString(10)}, y ${box.top.toString(10)}-${box.bottom.toString(10)} of ${next.width.toString(10)}x${next.height.toString(10)}`;
  }
  return {
    largest,
    at: `x ${(largestAt % next.width).toString(10)}, y ${(Math.floor(largestAt / next.width)).toString(10)}`,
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
  return `${name}'s material changed by ${change.largest.toString(10)} at ${change.at}; ${change.changedPixels.toString(10)} pixels changed, in ${change.changedBox}`;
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
        MODE_COUNT,
      );
      expect(appliedColors()).toBe(DEFAULT_THEME_CHOICE.mode);

      await Promise.all(
        THEME_MODES.map(async (mode) => {
          await expect
            .element(choice(THEME_COPY.modeLabel, THEME_COPY.modes[mode]))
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

    test.each(THEME_MODES)(
      "%s has a tooltip with no caption or content over the texture",
      { tags: ["visual-pointer"] },
      async (mode) => {
        await openPanel();
        const radio = choice(THEME_COPY.modeLabel, THEME_COPY.modes[mode]);
        const label = swatchLabel(radio.element());
        // The texture carries no caption, and whatever the swatch draws besides
        // its radio and tooltip, such as ornament, is hidden from assistive
        // technology, so the radio's name is all it announces.
        const texture = material(THEME_COPY.modes[mode]);

        expect(texture).toHaveProperty("textContent", "");
        expect(isDecorativeSwatch(texture)).toBe(true);

        const tooltip = page.getByRole(
          ...named("tooltip", THEME_COPY.modes[mode]),
        );

        await expect.element(tooltip).not.toBeInTheDocument();

        await radio.hover();

        await expect.element(tooltip).toBeVisible();

        await tooltip.hover();

        await expect.element(tooltip).toBeVisible();

        await userEvent.keyboard("{Escape}");

        await expect.element(tooltip).not.toBeInTheDocument();

        await page.getByText(THEME_COPY.modeLabel, { exact: true }).hover();
        await radio.hover();

        await expect.element(tooltip).toBeVisible();

        await page.getByText(THEME_COPY.modeLabel, { exact: true }).hover();

        await expect.element(tooltip).not.toBeInTheDocument();
        expect(label).toHaveProperty("textContent", THEME_COPY.modes[mode]);
      },
    );

    test("dismisses a focused name on Escape without changing the choice or closing the panel", {
      tags: ["keyboard-focus"],
    }, async () => {
      await openPanel();
      await choose(THEME_COPY.modeLabel, THEME_COPY.modes.dark);
      const radio = choice(THEME_COPY.modeLabel, THEME_COPY.modes.dark);
      const tooltip = page.getByRole(
        ...named("tooltip", THEME_COPY.modes.dark),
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
          page.getByRole(...named("tooltip", THEME_COPY.modes["soot-brass"])),
        )
        .toBeVisible();
    });

    test.each([LAPTOP_VIEWPORT, NARROWEST_VIEWPORT])(
      "keeps compact swatches and tooltips clear of the legend in Settings at $width px",
      { tags: ["visual-pointer"] },
      async (viewport) => {
        await resize(viewport);
        await render(<AppearanceChoices settings={true} />);
        const group = page.getByRole(...named("group", THEME_COPY.modeLabel));
        const first = group.getByRole(
          ...named("radio", THEME_COPY.modes.light),
        );
        const last = group.getByRole(...named("radio", THEME_COPY.modes.dark));
        await settled();
        const rowWidth = boxOfNow(last).right - boxOfNow(first).left;

        expect(rowWidth).toBeLessThanOrEqual(COMPACT_ROW_MAX_WIDTH);

        await first.hover();
        const tooltip = page.getByRole(
          ...named("tooltip", THEME_COPY.modes.light),
        );
        await settled();

        await expect.element(tooltip).toBeVisible();

        const legend = group.getByText(THEME_COPY.modeLabel, { exact: true });

        expect(boxOfNow(tooltip).top).toBeGreaterThanOrEqual(
          boxOfNow(legend).bottom,
        );
      },
    );

    test.each(THEME_MODES)(
      "%s tooltip never tints the rendered material",
      { tags: ["visual-pointer"] },
      async (mode) => {
        await render(<AppearanceChoices settings={true} />);
        const radio = choice(THEME_COPY.modeLabel, THEME_COPY.modes[mode]);
        await radio.click();
        await page.getByRole(...named("heading", SITE_COPY.name)).hover();
        await userEvent.keyboard("{Escape}");
        const texture = material(THEME_COPY.modes[mode]);
        await decodePaint(getComputedStyle(texture).backgroundImage);
        const { selector } = page.elementLocator(texture);
        await ornamentsPainted([selector]);
        const [uncovered] = await commands.materialPixels([selector]);
        await radio.hover();

        await expect
          .element(page.getByRole(...named("tooltip", THEME_COPY.modes[mode])))
          .toBeVisible();

        const [covered] = await commands.materialPixels([selector]);
        requireTestCondition(
          uncovered !== undefined && covered !== undefined,
          "The swatch disappeared while showing its tooltip",
        );
        const change = materialChange(uncovered, covered);

        expect(
          change.largest,
          changeMessage(THEME_COPY.modes[mode], change),
        ).toBeLessThanOrEqual(MATERIAL_CHANNEL_TOLERANCE);
      },
    );

    test.each(
      THEME_MODES.flatMap((mode) => [
        {
          mode,
          surface: "Settings",
          show: async (): Promise<void> => {
            await render(<AppearanceChoices settings={true} />);
          },
        },
        { mode, surface: "site panel", show: openPanel },
      ]),
    )(
      "$mode keeps every material unchanged in $surface",
      { tags: ["visual-pointer"] },
      async ({ mode, show }) => {
        await show();
        const materials = THEME_MODES.map((swatchMode) =>
          material(THEME_COPY.modes[swatchMode]),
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
        await choose(THEME_COPY.modeLabel, THEME_COPY.modes[mode]);
        await userEvent.keyboard("{Escape}");
        const after = await commands.materialPixels(selectors);
        for (const [index, swatchMode] of THEME_MODES.entries()) {
          const previous = before[index];
          const next = after[index];
          requireTestCondition(
            previous !== undefined && next !== undefined,
            "A swatch disappeared after changing appearance",
          );
          const change = materialChange(previous, next);

          expect(
            change.largest,
            changeMessage(THEME_COPY.modes[swatchMode], change),
          ).toBeLessThanOrEqual(MATERIAL_CHANNEL_TOLERANCE);
        }
      },
    );

    test("choosing Espresso Leather applies it at once", {
      tags: ["product-outcome"],
    }, async () => {
      await openPanel();
      await choose(THEME_COPY.modeLabel, THEME_COPY.modes.dark);
      await closePanel();

      expect(appliedChoice()).toStrictEqual({
        theme: DEFAULT_THEME_CHOICE.theme,
        mode: "dark",
      });
      expect(appliedColors()).toBe("dark");
    });

    test.each(THEME_MODES)(
      "%s applies, saves and ignores operating system changes",
      { tags: ["product-outcome"] },
      async (mode) => {
        await openPanel();
        await choose(THEME_COPY.modeLabel, THEME_COPY.modes.dark);
        await choose(THEME_COPY.modeLabel, THEME_COPY.modes[mode]);

        expect(appliedChoice().mode).toBe(mode);
        await expect
          .poll(() => document.cookie.split("; "))
          .toContain(`theme=parchment.${mode}`);
        expect(appliedColors()).toBe(mode);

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
        THEME_COPY.modeLabel,
        THEME_COPY.modes.light,
      ).element();
      requireTestCondition(
        first instanceof HTMLInputElement,
        "The swatch has no native radio",
      );
      await userEvent.keyboard("{Shift}");
      first.focus();
      await userEvent.keyboard("{ArrowRight}");

      await expect
        .element(choice(THEME_COPY.modeLabel, THEME_COPY.modes["soot-brass"]))
        .toBeChecked();
      expect(appliedChoice().mode).toBe("soot-brass");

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

        expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);

        for (const mode of THEME_MODES) {
          const radio = choice(
            THEME_COPY.modeLabel,
            THEME_COPY.modes[mode],
          ).element();
          const { width: targetWidth, height } = boxOfNow(radio);

          expect(targetWidth).toBeGreaterThanOrEqual(SWATCH_TARGET_PX);
          expect(height).toBeGreaterThanOrEqual(SWATCH_TARGET_PX);
        }
      },
    );

    test.for(THEME_IDS)(
      "the %s theme: its own fonts, and the site's name on one line, wide and on a phone",
      {
        tags: ["visual-pointer"],
      },
      async (id) => {
        await openPanel();
        await closePanel();

        expect(appliedChoice().theme).toBe(id);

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
