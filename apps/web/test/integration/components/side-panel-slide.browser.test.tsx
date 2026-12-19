import { PAGE_TEXT, GRIMOIRE_PANEL_LABELS, PANEL_TEXT, OVERVIEW_TEXT, sidePanelSlideFixture, headerPanelFixture, headerPanel2Fixture } from "../../../stories/fixtures/components/side-panel-slide.fixture.tsx";
import type { JSX } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { applyTheme } from "../themes/theme-test-kit.ts";
import { grimoirePanel } from "../../support/parts/grimoire-panel/browser.ts";
import {
  grimoireLayoutContent,
  trailContent,
} from "../../support/parts/header/browser.ts";
import { panelHeader } from "../../support/parts/side-panel/browser.ts";
import { toggleColors } from "../../support/parts/side-panel/header.ts";
import {
  closeButton,
  openPanel,
  panelButton,
  sitePanel,
  sitePanelFrame,
} from "../../support/parts/site-panel/browser.ts";
import { timerPreferences } from "../../support/parts/timer-preferences/browser.ts";
import {
  boxOfNow,
  LAPTOP_VIEWPORT,
  nextRenderingUpdate,
  PHONE_VIEWPORT,
  reduceMotion,
  settled,
  setViewport,
  tabForward,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";

vi.mock(
  import("next/navigation"),
  () => import("./router-test-kit.ts"),
);

const SLIDE_MS = 125;
const MS_PER_SECOND = 1000;
const BESIDE = 8;
// A panel speeds up as it goes, arriving or leaving.
const EASING = "ease-in";











function siteFrame(): JSX.Element {
  return (
    sidePanelSlideFixture()
  );
}

function grimoireFrame(): JSX.Element {
  return (
    headerPanelFixture()
  );
}

function timerFrame(): JSX.Element {
  return (
    headerPanel2Fixture()
  );
}

// Whether the user can see `dialog`, or would if it were in view. WebKit
// can still show a panel just after its slide ends, until its next style
// update, so the tests wait for this rather than read it as the slide ends.
function onScreen(dialog: HTMLDialogElement): boolean {
  return dialog.checkVisibility({ visibilityProperty: true });
}

// The next slide of `dialog` to start, and whether the dialog was on screen
// as it started: a panel sliding out still is.
function nextSlide(
  dialog: HTMLDialogElement,
): Promise<{ readonly onScreen: boolean }> {
  return new Promise((resolve) => {
    function started(event: TransitionEvent): void {
      if (event.target === dialog && event.propertyName === "translate") {
        dialog.removeEventListener("transitionrun", started);
        resolve({ onScreen: onScreen(dialog) });
      }
    }
    dialog.addEventListener("transitionrun", started);
  });
}

// The slides that start anywhere in the page from now on.
function recordSlides(): {
  readonly slides: string[];
  readonly stop: () => void;
} {
  const slides: string[] = [];
  function started(event: TransitionEvent): void {
    if (event.propertyName === "translate" && event.target instanceof Element) {
      slides.push(event.target.className);
    }
  }
  document.addEventListener("transitionrun", started);
  return {
    slides,
    stop: (): void => {
      document.removeEventListener("transitionrun", started);
    },
  };
}

// How `element` moves when `property` changes: how long it takes, in ms,
// and its easing.
function motionOf(
  element: Element,
  property: string,
): { readonly ms: number; readonly easing: string } {
  const style = getComputedStyle(element);
  const at = style.transitionProperty.split(", ").indexOf(property);
  const durations = style.transitionDuration.split(", ");
  const easings = style.transitionTimingFunction.split(", ");
  return {
    ms: Number.parseFloat(durations[at] ?? "0") * MS_PER_SECOND,
    easing: easings[at] ?? "",
  };
}

// How `dialog` slides.
function slideOf(dialog: HTMLDialogElement): {
  readonly ms: number;
  readonly easing: string;
} {
  return motionOf(dialog, "translate");
}

// Where each of `dialog`'s rows is laid out inside it, and how big it is,
// wherever its slide has moved it to.
function rowsOf(dialog: HTMLDialogElement): readonly string[] {
  const rows = dialog.firstElementChild?.children ?? [];
  return [...rows].map((row) => {
    if (!(row instanceof HTMLElement)) {
      return row.tagName;
    }
    return `${row.offsetLeft},${row.offsetTop} ${row.offsetWidth}x${row.offsetHeight}`;
  });
}

// Clicks the middle of box, wherever the page has put something there.
async function clickAt(box: DOMRect): Promise<void> {
  await userEvent.click(page.elementLocator(document.documentElement), {
    force: true,
    position: {
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
    },
  });
}

// The breadcrumbs, which give the docked panels room at their ends.
function breadcrumbs(): Element {
  const trail = trailContent();
  if (trail === null) {
    throw new Error("The breadcrumbs are not in the page");
  }
  return trail;
}

// The page beside the quest panel, which gives it room.
function grimoireLayout(): Element {
  const layout = grimoireLayoutContent();
  if (layout === null) {
    throw new Error("The quest page is not in the page");
  }
  return layout;
}

describe("side panel slide", () => {
  beforeEach(() => {
    applyTheme();
  });

  describe("use_case_use_on_phone: side panels slide", () => {
    beforeEach(async () => {
      await reduceMotion(false);
    });

    afterEach(async () => {
      await reduceMotion();
      await setViewport(LAPTOP_VIEWPORT);
    });

    test.for([LAPTOP_VIEWPORT, PHONE_VIEWPORT])(
      "the site panel slides in when the user opens it and out when they close it at $width px",
      {
        tags: ["visual-pointer"],
      },
      async (viewport) => {
        await setViewport(viewport);
        await render(siteFrame());
        const dialog = sitePanelFrame();
        const opening = nextSlide(dialog);
        await panelButton().click();
        await opening;

        expect(slideOf(dialog)).toStrictEqual({ ms: SLIDE_MS, easing: EASING });

        await settled(dialog, "The site panel");

        await expect
          .poll(() => onScreen(dialog), { message: "it has slid in" })
          .toBe(true);

        const openRows = rowsOf(dialog);

        const closing = nextSlide(dialog);
        await closeButton().click();

        expect(
          (await closing).onScreen,
          "it stays on screen while it slides out",
        ).toBe(true);
        expect(dialog.open).toBe(false);
        expect(rowsOf(dialog), "its rows keep their spacing").toStrictEqual(
          openRows,
        );
        expect(slideOf(dialog)).toStrictEqual({ ms: SLIDE_MS, easing: EASING });

        await settled(dialog, "The site panel");

        await expect
          .poll(() => onScreen(dialog), {
            message: "it has gone once it slid out",
          })
          .toBe(false);
        expect(
          document.documentElement.scrollWidth,
          "the page doesn't scroll sideways to it",
        ).toBeLessThanOrEqual(viewport.width);
      },
    );

    test("the quest panel starts closed and the dock slides when the user closes and opens it", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(LAPTOP_VIEWPORT);
      const loading = recordSlides();
      await render(grimoireFrame());

      await expect.element(grimoirePanel.dialog()).not.toBeInTheDocument();

      await nextRenderingUpdate();
      loading.stop();

      expect(loading.slides, "nothing slides as the page loads").toStrictEqual(
        [],
      );

      await grimoirePanel.open();
      const dialog = grimoirePanel.frame();
      const content = page.getByText(OVERVIEW_TEXT, { exact: true });
      const docked = boxOfNow(content);

      expect(docked.right).toBeLessThan(boxOfNow(dialog).left);

      const openRows = rowsOf(dialog);
      const closing = nextSlide(dialog);
      await grimoirePanel.closeButton(GRIMOIRE_PANEL_LABELS.collapse).click();

      expect((await closing).onScreen, "it slides out").toBe(true);
      expect(rowsOf(dialog), "its rows keep their spacing").toStrictEqual(
        openRows,
      );
      expect(slideOf(dialog)).toStrictEqual({ ms: SLIDE_MS, easing: EASING });
      expect(
        motionOf(grimoireLayout(), "padding-inline-end"),
        "the page takes the room back at the panel's pace",
      ).toStrictEqual({ ms: SLIDE_MS, easing: EASING });
      expect(
        motionOf(breadcrumbs(), "margin-inline-end"),
        "so do the breadcrumbs",
      ).toStrictEqual({ ms: SLIDE_MS, easing: EASING });

      await settled(document, "The page");

      const undocked = boxOfNow(content);

      expect(undocked.left).toBe(docked.left);
      expect(undocked.width).toBeGreaterThan(docked.width);
      await expect
        .poll(() => onScreen(dialog), {
          message: "it has gone once it slid out",
        })
        .toBe(false);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        LAPTOP_VIEWPORT.width,
      );

      const opening = nextSlide(dialog);
      await grimoirePanel.trigger(GRIMOIRE_PANEL_LABELS.expand).click();
      await opening;

      expect(slideOf(dialog)).toStrictEqual({ ms: SLIDE_MS, easing: EASING });
      expect(
        motionOf(grimoireLayout(), "padding-inline-end"),
        "the page makes room at the panel's pace",
      ).toStrictEqual({ ms: SLIDE_MS, easing: EASING });
      expect(
        motionOf(breadcrumbs(), "margin-inline-end"),
        "so do the breadcrumbs",
      ).toStrictEqual({ ms: SLIDE_MS, easing: EASING });

      await settled(document, "The page");

      await expect
        .poll(() => onScreen(dialog), { message: "it has slid back in" })
        .toBe(true);
    });
  });

  describe("use_case_use_on_phone: quest panel drawer", () => {
    beforeEach(async () => {
      await reduceMotion();
      await setViewport(PHONE_VIEWPORT);
      await render(grimoireFrame());
    });

    test("wraps keyboard focus and returns it to the opening tab on Escape", {
      tags: ["keyboard-focus"],
    }, async () => {
      await grimoirePanel.open();
      const close = grimoirePanel.closeButton(GRIMOIRE_PANEL_LABELS.collapse);
      const members = grimoirePanel
        .dialog(GRIMOIRE_PANEL_LABELS.label)
        .getByRole(...named("link", PANEL_TEXT));

      await expect.element(close).toHaveFocus();

      await tabForward();

      await expect.element(members).toHaveFocus();

      await tabForward();

      await expect.element(close).toHaveFocus();

      await userEvent.keyboard("{Escape}");

      await expect
        .element(grimoirePanel.trigger(GRIMOIRE_PANEL_LABELS.expand))
        .toHaveFocus();
    });

    test("closes when the user taps beside it", {
      tags: ["visual-pointer"],
    }, async () => {
      await grimoirePanel.open();
      const panel = grimoirePanel.dialog(GRIMOIRE_PANEL_LABELS.label);
      const bounds = boxOfNow(panel);
      // Below the drawer's tab, which stands beside its top edge.
      await userEvent.click(page.elementLocator(document.documentElement), {
        force: true,
        position: {
          x: bounds.left - BESIDE,
          y: bounds.top + bounds.height / 2,
        },
      });

      await expect.element(panel).not.toBeInTheDocument();
      await expect
        .element(grimoirePanel.trigger(GRIMOIRE_PANEL_LABELS.expand))
        .toHaveFocus();
    });
  });

  describe("use_case_use_on_phone: a panel's heading closes it", () => {
    beforeEach(async () => {
      await reduceMotion();
    });

    afterEach(async () => {
      await setViewport(LAPTOP_VIEWPORT);
    });

    test.for([LAPTOP_VIEWPORT, PHONE_VIEWPORT])(
      "a click where the site panel's button stood closes it at $width px",
      {
        tags: ["visual-pointer"],
      },
      async (viewport) => {
        await setViewport(viewport);
        await render(siteFrame());
        const button = boxOfNow(panelButton());
        await panelButton().click();

        await expect.element(sitePanel()).toBeVisible();

        expect(
          sitePanel().getByRole("heading").query(),
          "the heading carries no title",
        ).toBeNull();

        await clickAt(button);

        await expect.element(sitePanel()).not.toBeInTheDocument();
        await expect.element(panelButton()).toHaveFocus();
      },
    );

    test("the docked quest panel has no heading and its toggle closes it", {
      tags: ["visual-pointer"],
    }, async () => {
      await render(grimoireFrame());
      const panel = grimoirePanel.dialog(GRIMOIRE_PANEL_LABELS.label);
      await grimoirePanel.open();

      await expect.element(panel).toBeVisible();

      expect(panel.getByRole("heading").query()).toBeNull();

      await panel
        .getByRole(...named("button", GRIMOIRE_PANEL_LABELS.collapse))
        .click();

      await expect.element(panel).not.toBeInTheDocument();
      await expect
        .element(grimoirePanel.trigger(GRIMOIRE_PANEL_LABELS.expand))
        .toHaveFocus();
    });

    test("the quest panel drawer has no heading and its toggle closes it", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(PHONE_VIEWPORT);
      await render(grimoireFrame());
      await grimoirePanel.open();
      const panel = grimoirePanel.dialog(GRIMOIRE_PANEL_LABELS.label);

      expect(panel.getByRole("heading").query()).toBeNull();

      await panel
        .getByRole(...named("button", GRIMOIRE_PANEL_LABELS.collapse))
        .click();

      await expect.element(panel).not.toBeInTheDocument();
      await expect
        .element(grimoirePanel.trigger(GRIMOIRE_PANEL_LABELS.expand))
        .toHaveFocus();
    });

    test("a click where the Timer preferences' button stood, on their empty heading, closes them", {
      tags: ["visual-pointer"],
    }, async () => {
      await render(timerFrame());
      const button = boxOfNow(timerPreferences.trigger());
      await timerPreferences.open();
      const panel = timerPreferences.dialog();

      expect(
        panel.getByRole("heading").query(),
        "the heading carries no title",
      ).toBeNull();

      await clickAt(button);

      await expect.element(panel).not.toBeInTheDocument();
      await expect.element(timerPreferences.trigger()).toHaveFocus();
    });
  });

  describe("use_case_use_on_phone: a panel's header highlights its toggle", () => {
    beforeEach(async () => {
      await reduceMotion();
    });

    afterEach(async () => {
      await setViewport(LAPTOP_VIEWPORT);
    });

    const panels = [
      {
        name: "site panel",
        frame: siteFrame,
        open: openPanel,
        dialog: sitePanel,
        toggle: closeButton,
      },
      {
        name: "grimoire panel",
        frame: grimoireFrame,
        open: grimoirePanel.open,
        dialog: grimoirePanel.dialog,
        toggle: grimoirePanel.closeButton,
      },
      {
        name: "Timer preferences",
        frame: timerFrame,
        open: timerPreferences.open,
        dialog: timerPreferences.dialog,
        toggle: timerPreferences.closeButton,
      },
    ];

    test.for(
      panels.flatMap((panel) =>
        [LAPTOP_VIEWPORT, PHONE_VIEWPORT].map((viewport) => ({
          ...panel,
          viewport,
          width: viewport.width,
        })),
      ),
    )(
      "the $name header and toggle show the same hover at $width px",
      { tags: ["visual-pointer"] },
      async ({ frame, open, dialog, toggle, viewport }) => {
        await setViewport(viewport);
        await render(frame());
        await open();
        const panel = dialog();
        const button = toggle();
        await settled(panel, "The side panel");
        const header = panelHeader(panel);

        await panel.hover();
        const resting = toggleColors(button.element());

        expect(getComputedStyle(button.element()).boxShadow).not.toContain(
          "inset",
        );

        await button.hover();
        const hovered = toggleColors(button.element());
        const { boxShadow, cursor } = getComputedStyle(button.element());

        expect(boxShadow).not.toContain("inset");
        expect(hovered).not.toStrictEqual(resting);
        expect(cursor).toBe("pointer");

        await header.hover();

        expect(getComputedStyle(header.element()).cursor).toBe(cursor);
        expect(toggleColors(button.element())).toStrictEqual(hovered);
        expect(header.element()).toHaveProperty("tabIndex", -1);
        await expect.element(button).toHaveAttribute("aria-expanded", "true");

        await panel.hover();

        expect(toggleColors(button.element())).toStrictEqual(resting);
      },
    );
  });

  test("docked Timer preferences leaves the page in reach and starts closed when the user returns", {
    tags: ["visual-pointer"],
  }, async () => {
    await reduceMotion();
    await setViewport(LAPTOP_VIEWPORT);
    const shown = await render(timerFrame());
    const content = page.getByText(PAGE_TEXT, { exact: true });
    const panel = timerPreferences.dialog();
    const undocked = boxOfNow(content);

    await timerPreferences.open();

    const docked = boxOfNow(content);

    expect(docked.right).toBeLessThan(boxOfNow(panel).left);
    expect(docked.left).toBe(undocked.left);
    expect(docked.width).toBeLessThan(undocked.width);

    await content.click();

    await expect.element(panel).toBeVisible();

    await timerPreferences.closeButton().click();

    await expect.element(panel).not.toBeInTheDocument();
    expect(boxOfNow(content).width).toBe(undocked.width);

    await timerPreferences.open();
    await shown.unmount();
    await render(timerFrame());

    await expect.element(timerPreferences.trigger()).toBeVisible();
    await expect.element(panel).not.toBeInTheDocument();
    expect(boxOfNow(content).width).toBe(undocked.width);
  });

  describe("use_case_use_on_phone: side panels with reduced motion", () => {
    beforeEach(async () => {
      await reduceMotion();
    });

    test.for([LAPTOP_VIEWPORT, PHONE_VIEWPORT])(
      "the site panel opens and closes at once at $width px",
      {
        tags: ["visual-pointer"],
      },
      async (viewport) => {
        await setViewport(viewport);
        await render(siteFrame());
        const recorded = recordSlides();
        await panelButton().click();

        await expect.element(sitePanel()).toBeVisible();

        await closeButton().click();

        await expect.element(sitePanel()).not.toBeInTheDocument();

        await nextRenderingUpdate();
        recorded.stop();

        expect(recorded.slides).toStrictEqual([]);
      },
    );
  });
});
