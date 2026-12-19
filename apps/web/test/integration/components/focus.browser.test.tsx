// "use_case_choose_theme" in use-cases/appearance.md, in Chromium and
// WebKit: how each theme draws focus, read from the computed styles. Focus
// draws no filter, which would make the element a containing block for its
// positioned descendants, so a link card's overlay still covers the whole
// card; the message's field box shows the message's focus with an outline;
// and the theme's glow is one more layer of the focused element's
// box-shadow.
// test/integration/themes/signed-in-pages.browser.test.tsx covers the signed-in pages
// each theme styles.

import { GRIMOIRE_NAME, ADD_FIELD_LABEL, SEARCH_LABEL, FOLIO_HEADING, BEFORE_LABEL, focusFixture, focus2Fixture, focus3Fixture, focus4Fixture, focus5Fixture, focus6Fixture } from "../../../stories/fixtures/components/focus.fixture.tsx";
import type { JSX } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { commands, type Locator, page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { THEME_COPY } from "@/shared/presentation/copy/theme.ts";
import { THEMES } from "@/shared/presentation/themes/themes.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";
import { swatchLabel } from "../../support/parts/appearance/browser.ts";
import { tabForward } from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import { focusLook, showsGlow } from "./focus-look-test-kit.ts";

vi.mock(
  import("next/navigation"),
  () => import("./router-test-kit.ts"),
);

// How far, in pixels, a link card's overlay may be from the card's size.
const OVERLAY_TOLERANCE = 1;

// The button the keyboard starts from, before the element under test.







// What a theme shows around a focused element beside its outline: whether
// it glows.
interface FocusShadows {
  readonly glow: boolean;
}

// No theme draws a glow around focus beside its outline.
const FOCUS_SHADOWS: FocusShadows = { glow: false };

const BEFORE_BUTTON: JSX.Element = (
  focus6Fixture()
);

// Focuses the button before the element under test from the keyboard.
async function focusBefore(): Promise<void> {
  page
    .getByRole(...named("button", BEFORE_LABEL))
    .element()
    .focus();
  await userEvent.keyboard("{Shift}");
}

// How a focused element draws its focus, as the tests below compare it with
// what each theme should draw.
interface DrawnFocus {
  readonly focusVisible: boolean;
  readonly filter: string;
  readonly glow: boolean;
}

function drawnFocus(node: Element, box: Element = node): DrawnFocus {
  const look = focusLook(box);
  return {
    focusVisible: node.matches(":focus-visible"),
    filter: look.filter,
    glow: showsGlow(look),
  };
}

// What a theme should draw around a focused element: :focus-visible
// matched, no filter, and the theme's glow.
function expectedFocus(expected: FocusShadows): DrawnFocus {
  return {
    focusVisible: true,
    filter: "none",
    glow: expected.glow,
  };
}

// Focuses a quest's link card from the keyboard and reads how it draws
// its focus, and how far its overlay is from the card's size. WebKit's Tab
// skips links unless the user turns that on, so the link is focused once
// the keyboard has been used rather than tabbed to.
async function renderLinkCard(): Promise<Locator> {
  await render(
    focusFixture({ BEFORE_BUTTON }),
  );
  await focusBefore();
  const link = page.getByRole(...named("link", GRIMOIRE_NAME));
  link.element().focus();
  return link;
}

function drawnLinkCardFocus(
  node: Element,
): DrawnFocus & { readonly overlayOff: number } {
  if (!(node instanceof HTMLElement)) {
    throw new TypeError("The element is not an HTML element");
  }
  const after = getComputedStyle(node, "::after");
  const card = page
    .getByRole("listitem")
    .filter({ has: page.getByRole(...named("link", GRIMOIRE_NAME)) })
    .query();
  return {
    ...drawnFocus(node),
    overlayOff: Math.max(
      Math.abs(Number.parseFloat(after.width) - (card?.clientWidth ?? 0)),
      Math.abs(Number.parseFloat(after.height) - (card?.clientHeight ?? 0)),
    ),
  };
}

// Tabs onto the leading button so the browser enters keyboard modality, then
// moves focus to target so :focus-visible matches across Chromium, WebKit and
// Firefox (even for links and tabindex=-1 headings).
async function focusFromKeyboard(target: Locator): Promise<void> {
  await tabForward();
  target.element().focus();
}

function ignoreChange(): void {
  // SearchField requires an onValueChange callback; focus tests don't edit text.
}

function outlineOf(
  node: Element,
  pseudo?: string,
): {
  readonly style: string;
  readonly width: number;
} {
  const computed = getComputedStyle(node, pseudo);
  return {
    style: computed.outlineStyle,
    width: Number.parseFloat(computed.outlineWidth),
  };
}

describe("use_case_choose_theme", () => {
  describe.each(THEMES)("the %s theme", (id) => {
    beforeEach(() => {
      applyTheme(id);
    });

    test("a focused link card draws no filter, so its overlay covers the card", {
      tags: ["visual-pointer"],
    }, async () => {
      const link = await renderLinkCard();

      await expect.element(link).toHaveFocus();

      const focus = drawnLinkCardFocus(link.element());

      expect(focus.overlayOff).toBeLessThanOrEqual(OVERLAY_TOLERANCE);
      expect({ ...focus, overlayOff: 0 }).toStrictEqual({
        ...expectedFocus(FOCUS_SHADOWS),
        overlayOff: 0,
      });
    });
  });
});

describe("forced-colors focus indicators", () => {
  beforeEach(() => {
    applyTheme("ivory-vellum");
  });

  afterEach(async () => {
    await commands.emulateForcedColors("none");
  });

  test("add box field uses its custom focus style in standard themes and draws an outline in Forced Colors mode", {
    tags: ["keyboard-focus"],
  }, async () => {
    await render(
      focus2Fixture({ BEFORE_BUTTON }),
    );
    const input = page.getByRole(...named("textbox", ADD_FIELD_LABEL));

    await focusFromKeyboard(input);

    await expect.element(input).toHaveFocus();
    expect(outlineOf(input.element()).style).toBe("none");

    await commands.emulateForcedColors("active");

    expect(outlineOf(input.element())).toStrictEqual({
      style: "solid",
      width: 2,
    });

    input.element().blur();

    expect(outlineOf(input.element()).style).toBe("none");
  });

  test("search field keeps no inner outline in standard themes and draws an outline in Forced Colors mode", {
    tags: ["keyboard-focus"],
  }, async () => {
    await render(
      focus3Fixture({ BEFORE_BUTTON, ignoreChange }),
    );
    const input = page.getByRole(...named("searchbox", SEARCH_LABEL));

    await focusFromKeyboard(input);

    await expect.element(input).toHaveFocus();
    expect(outlineOf(input.element()).style).toBe("none");

    await commands.emulateForcedColors("active");

    expect(outlineOf(input.element())).toStrictEqual({
      style: "solid",
      width: 2,
    });

    input.element().blur();

    expect(outlineOf(input.element()).style).toBe("none");
  });

  test("appearance choices draw the dashed label outline in Forced Colors mode without duplicating an outline on the radio overlay", {
    tags: ["keyboard-focus"],
  }, async () => {
    await commands.emulateForcedColors("active");
    await render(
      focus4Fixture({ BEFORE_BUTTON }),
    );
    const radio = page.getByRole(
      ...named("radio", THEME_COPY.themes["ivory-vellum"]),
    );

    await focusFromKeyboard(radio);

    await expect.element(radio).toHaveFocus();
    expect(outlineOf(swatchLabel(radio.element()))).toStrictEqual({
      style: "dashed",
      width: 2,
    });
    expect(outlineOf(radio.element()).style).toBe("none");
  });

  test("finder link draws its full-row overlay outline in Forced Colors mode without duplicating an outline on the link text", {
    tags: ["keyboard-focus"],
  }, async () => {
    await commands.emulateForcedColors("active");
    const link = await renderLinkCard();

    await expect.element(link).toHaveFocus();
    expect(outlineOf(link.element(), "::after")).toStrictEqual({
      style: "solid",
      width: 2,
    });
    expect(outlineOf(link.element()).style).toBe("none");
  });

  test("a programmatically focused folio heading draws a visible outline in Forced Colors mode after keyboard input", {
    tags: ["keyboard-focus"],
  }, async () => {
    await commands.emulateForcedColors("active");
    await render(
      focus5Fixture({ BEFORE_BUTTON }),
    );
    const heading = page.getByRole(...named("heading", FOLIO_HEADING));

    await focusFromKeyboard(heading);

    await expect.element(heading).toHaveFocus();

    const outline = outlineOf(heading.element());

    expect(outline.style).not.toBe("none");
    expect(outline.width).toBeGreaterThanOrEqual(2);
  });
});
