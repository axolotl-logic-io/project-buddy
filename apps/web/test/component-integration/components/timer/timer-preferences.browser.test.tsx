import { parse, wcagContrast } from "culori";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { commands, page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { StreamUrlGenerator } from "@/components/timer/stream-url-generator.tsx";
import { THEME_MODES } from "@/themes/themes.ts";
import { timerPath } from "@/timer/schedule.ts";
import { SOUNDS_COPY } from "@/ui/copy/sounds.ts";
import { THEME_COPY } from "@/ui/copy/theme.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { swatchLabel } from "../../../support/parts/appearance/browser.ts";
import {
  openPanel,
  sitePanel,
} from "../../../support/parts/site-panel/browser.ts";
import { litMarkers } from "../../../support/parts/timer-dial/browser.ts";
import { timerPreferences } from "../../../support/parts/timer-preferences/browser.ts";
import { listenForSounds } from "../../../support/sound-test-kit.ts";
import {
  boxOfNow,
  reduceMotion,
  settled,
  setViewport,
  tabForward,
} from "../../../support/stable/browser.ts";
import { named } from "../../../support/stable/named.ts";
import {
  countdown,
  minutesAfter,
  phaseHeading,
  progressColor,
  renderTimer,
  sand,
  sandHeight,
  T,
  timerIllustration,
  timerStage,
} from "../../../support/timer/timer-test-kit.tsx";
import { applyTheme } from "../../themes/theme-test-kit.ts";

vi.mock(
  import("next/navigation"),
  () => import("../../../support/timer/timer-router.ts"),
);

const SCHEDULE = { workMinutes: 50, breakMinutes: 10, startMs: T } as const;
const PHONE_WIDTH = 320;
const DESKTOP_WIDTH = 1280;
const HEIGHT = 900;
const PARTWAY = 25;
const TWO_HOURS = 120;
const AA_TEXT_CONTRAST = 4.5;
const AA_GRAPHIC_CONTRAST = 3;

function selectedAppearance(name: string): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("radio", name));
}

async function selectSiteAppearance(name: string): Promise<void> {
  const label = swatchLabel(selectedAppearance(name).element());
  await userEvent.click(label);
}

// The colour behind `element`: the first background colour on it or an
// element it sits in, or the page's paper under any texture.
function backdrop(element: Element): string {
  for (
    let current: Element | null = element;
    current !== null;
    current = current.parentElement
  ) {
    const color = getComputedStyle(current).backgroundColor;
    if (parse(color)?.alpha !== 0) {
      return color;
    }
  }
  return getComputedStyle(document.documentElement).getPropertyValue(
    "--background",
  );
}

describe("Timer preferences", () => {
  beforeAll(() => commands.serveAppearancePreference());

  beforeEach(() => {
    applyTheme("parchment");
  });

  afterEach(async () => {
    if ("cookieStore" in globalThis) {
      await globalThis.cookieStore.delete("theme");
    }
  });

  test("use_case_timer_choose_appearance", {
    tags: ["product-outcome"],
  }, async () => {
    await setViewport({ width: DESKTOP_WIDTH, height: HEIGHT });
    // A former timer-only preference must not override the shared appearance.
    localStorage.setItem("timer-appearance", "manuscript");
    const shown = await renderTimer(SCHEDULE, minutesAfter(SCHEDULE, PARTWAY));
    const initialInk = getComputedStyle(countdown().element()).color;
    await openPanel();

    await expect
      .element(selectedAppearance(THEME_COPY.modes.light))
      .toBeChecked();

    await selectSiteAppearance(THEME_COPY.modes["soot-brass"]);

    await expect
      .element(selectedAppearance(THEME_COPY.modes["soot-brass"]))
      .toBeChecked();
    expect(getComputedStyle(countdown().element()).color).not.toBe(initialInk);
    expect(getComputedStyle(countdown().element()).color).toBe(
      getComputedStyle(document.body).color,
    );
    await expect
      .poll(() => document.cookie.split("; "))
      .toContain("theme=parchment.soot-brass");
    await expect.element(countdown()).toHaveTextContent("25:00");
    await expect
      .element(page.getByText("Project Buddy · Timer", { exact: true }))
      .not.toBeInTheDocument();

    await shown.unmount();
    await renderTimer(SCHEDULE, minutesAfter(SCHEDULE, SCHEDULE.workMinutes));

    await expect.element(sitePanel()).not.toBeInTheDocument();

    await openPanel();

    await expect
      .element(selectedAppearance(THEME_COPY.modes["soot-brass"]))
      .toBeChecked();
    await expect.element(phaseHeading("Break")).toBeVisible();
    await expect.element(countdown()).toHaveTextContent("10:00");
  });

  test("use_case_timer_copy_link", { tags: ["product-outcome"] }, async () => {
    await setViewport({ width: DESKTOP_WIDTH, height: HEIGHT });
    await renderTimer(SCHEDULE);

    await expect
      .element(page.getByRole(...named("button", TIMER_COPY.copyLink)))
      .not.toBeInTheDocument();

    await timerPreferences.open();

    await expect
      .element(timerPreferences.dialog().getByRole("radio"))
      .not.toBeInTheDocument();

    const copy = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await timerPreferences
      .dialog()
      .getByRole(...named("button", TIMER_COPY.copyLink))
      .click();

    expect(copy).toHaveBeenCalledWith(globalThis.location.href);
    await expect
      .element(
        timerPreferences
          .dialog()
          .getByRole(...named("button", TIMER_COPY.copiedLabel)),
      )
      .toBeVisible();

    copy.mockRejectedValue(new Error("Clipboard denied"));
    await timerPreferences
      .dialog()
      .getByRole(...named("button", TIMER_COPY.copiedLabel))
      .click();

    await expect
      .element(
        timerPreferences
          .dialog()
          .getByRole(...named("button", TIMER_COPY.copyFailedLabel)),
      )
      .toBeVisible();
    await expect
      .element(timerPreferences.dialog().getByRole("status"))
      .toHaveTextContent(TIMER_COPY.copyFailed);
    await expect.element(countdown()).toBeVisible();
  });

  test("silences the Timer when Timer sounds are off in Timer preferences", {
    tags: ["product-outcome"],
  }, async () => {
    const played = listenForSounds();
    await setViewport({ width: DESKTOP_WIDTH, height: HEIGHT });
    const { returnToTabAt } = await renderTimer(SCHEDULE, T, {
      signedIn: false,
    });
    await timerPreferences.open();
    const timerSounds = timerPreferences
      .dialog()
      .getByRole(...named("checkbox", SOUNDS_COPY.kinds.timer));

    await expect.element(timerSounds).toBeChecked();
    await expect
      .element(
        timerPreferences
          .dialog()
          .getByRole(...named("checkbox", SOUNDS_COPY.kinds.experience)),
      )
      .not.toBeInTheDocument();

    await timerSounds.click();

    await expect.element(timerSounds).not.toBeChecked();

    returnToTabAt(minutesAfter(SCHEDULE, SCHEDULE.workMinutes));

    await expect.element(phaseHeading("Break")).toBeVisible();
    expect(played()).toStrictEqual([]);
  });

  test("the phone drawer traps focus, closes with Escape, and restores focus", {
    tags: ["keyboard-focus"],
  }, async () => {
    await reduceMotion();
    await setViewport({ width: PHONE_WIDTH, height: HEIGHT });
    await renderTimer(SCHEDULE);
    await timerPreferences.open();
    const close = timerPreferences.closeButton();

    await expect.element(close).toHaveFocus();

    const generator = timerPreferences
      .dialog()
      .getByRole(...named("button", TIMER_COPY.makeStreamUrl));

    await generator.click();
    const streamDialog = page.getByRole(
      ...named("dialog", TIMER_COPY.makeStreamUrl),
    );

    await expect.element(streamDialog).toBeVisible();
    await expect
      .element(
        streamDialog.getByRole(...named("button", TIMER_COPY.closeStreamUrl)),
      )
      .toHaveFocus();

    await userEvent.keyboard("{Escape}");

    await expect.element(streamDialog).not.toBeInTheDocument();
    await expect.element(generator).toHaveFocus();

    await tabForward();
    const timerSounds = timerPreferences
      .dialog()
      .getByRole(...named("checkbox", SOUNDS_COPY.kinds.timer));

    await expect.element(timerSounds).toHaveFocus();

    await tabForward();

    await expect.element(close).toHaveFocus();

    await userEvent.keyboard("{Escape}");

    await expect.element(timerPreferences.dialog()).not.toBeInTheDocument();
    await expect.element(timerPreferences.trigger()).toHaveFocus();
  });

  test("copies the Focus URL selected for a running timer", {
    tags: ["product-outcome"],
  }, async () => {
    await render(<StreamUrlGenerator initialSchedule={SCHEDULE} />);
    await page.getByRole(...named("button", TIMER_COPY.makeStreamUrl)).click();
    const theme = page.getByRole(...named("combobox", TIMER_COPY.streamTheme));
    await theme.selectOptions("soot-brass");
    const copy = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    try {
      await page.getByRole(...named("button", TIMER_COPY.streamCopy)).click();

      expect(copy).toHaveBeenCalledWith(
        `${globalThis.location.origin}${timerPath(SCHEDULE)}?mode=focus&theme=soot-brass`,
      );
      await expect
        .element(page.getByRole("status"))
        .toHaveTextContent(TIMER_COPY.copied);
    } finally {
      copy.mockRestore();
    }
  });

  test.each([
    { mode: "light", countdownBeside: true, nextBelow: false },
    { mode: "soot-brass", countdownBeside: false, nextBelow: true },
    { mode: "dark", countdownBeside: false, nextBelow: true },
  ])(
    "the $mode preview lays out the readout like a running Timer",
    { tags: ["visual-pointer"] },
    async ({ mode, countdownBeside, nextBelow }) => {
      await setViewport({ width: DESKTOP_WIDTH, height: HEIGHT });
      applyTheme("parchment", "dark");
      await render(<StreamUrlGenerator initialSchedule={SCHEDULE} />);
      await page
        .getByRole(...named("button", TIMER_COPY.makeStreamUrl))
        .click();
      const dialog = page.getByRole(
        ...named("dialog", TIMER_COPY.makeStreamUrl),
      );
      await dialog
        .getByRole(...named("combobox", TIMER_COPY.streamTheme))
        .selectOptions(mode);
      const preview = dialog.getByRole("figure");
      const art = boxOfNow(timerIllustration(preview.element()));
      const readout = boxOfNow(preview.getByRole("timer"));
      const next = boxOfNow(
        preview.getByText(TIMER_COPY.next("break"), { exact: true }),
      );

      expect(readout.left > art.right).toBe(countdownBeside);
      expect(readout.top).toBeGreaterThan(art.top);
      expect(readout.bottom).toBeLessThan(art.bottom);
      expect(next.top > art.bottom).toBe(nextBelow);
    },
  );

  test.each([PHONE_WIDTH, DESKTOP_WIDTH])(
    "shows Timer preferences actions on separate rows at %i CSS pixels",
    { tags: ["visual-pointer"] },
    async (width) => {
      await reduceMotion();
      await setViewport({ width, height: HEIGHT });
      applyTheme("parchment", "dark");
      await renderTimer(SCHEDULE);
      await timerPreferences.open();

      const panel = timerPreferences.dialog();
      const close = timerPreferences.closeButton();
      const copy = panel.getByRole(...named("button", TIMER_COPY.copyLink));
      const generator = panel.getByRole(
        ...named("button", TIMER_COPY.makeStreamUrl),
      );

      await expect.element(copy).toBeVisible();
      await expect.element(generator).toBeVisible();

      const copyBounds = boxOfNow(copy);

      expect(copyBounds.top).toBeGreaterThanOrEqual(boxOfNow(close).bottom);

      const generatorBounds = boxOfNow(generator);

      expect(generatorBounds.top).toBeGreaterThan(copyBounds.bottom);

      const timerSounds = panel.getByRole(
        ...named("checkbox", SOUNDS_COPY.kinds.timer),
      );

      await expect.element(timerSounds).toBeVisible();
      expect(boxOfNow(timerSounds).top).toBeGreaterThan(generatorBounds.bottom);
    },
  );

  test.each(THEME_MODES)(
    "%s fits on phones in work, break, and hour-long periods",
    { tags: ["visual-pointer"] },
    async (mode) => {
      await reduceMotion();
      await setViewport({ width: PHONE_WIDTH, height: HEIGHT });
      const longSchedule = { ...SCHEDULE, workMinutes: TWO_HOURS } as const;
      applyTheme("parchment", mode);
      const { returnToTabAt } = await renderTimer(longSchedule);
      await timerPreferences.open();

      // The illustration sits on the page's own texture and adds no second
      // paper surface.
      expect(
        parse(getComputedStyle(timerStage()).backgroundColor)?.alpha,
        "the timer's stage paints no surface of its own",
      ).toBe(0);

      const paper = backdrop(timerStage());
      for (const element of [
        countdown().element(),
        phaseHeading("Work").element(),
        page.getByText(TIMER_COPY.next("break"), { exact: true }).element(),
      ]) {
        expect(
          wcagContrast(getComputedStyle(element).color, paper),
        ).toBeGreaterThanOrEqual(AA_TEXT_CONTRAST);
      }

      expect(wcagContrast(progressColor(), paper)).toBeGreaterThanOrEqual(
        AA_GRAPHIC_CONTRAST,
      );

      await userEvent.keyboard("{Escape}");

      await expect.element(countdown()).toHaveTextContent("02:00:00");

      await settled();
      const bounds = boxOfNow(countdown());
      const circle = boxOfNow(timerIllustration());
      const centerX = bounds.left + bounds.width / 2;

      expect(centerX).toBeCloseTo(circle.left + circle.width / 2, 0);
      expect(bounds.left).toBeGreaterThanOrEqual(0);
      expect(bounds.right).toBeLessThanOrEqual(PHONE_WIDTH);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        PHONE_WIDTH,
      );

      returnToTabAt(minutesAfter(longSchedule, TWO_HOURS));

      await expect.element(phaseHeading("Break")).toBeVisible();
      await expect.element(countdown()).toHaveTextContent("10:00");
    },
  );

  test.each(["soot-brass", "dark"] as const)(
    "%s lights symbols as the arc passes them and resets with the next period",
    { tags: ["discoverability"] },
    async (mode) => {
      await reduceMotion();
      applyTheme("parchment", mode);
      await setViewport({ width: PHONE_WIDTH, height: HEIGHT });
      const { returnToTabAt } = await renderTimer(SCHEDULE);
      await settled();
      const dialBounds = boxOfNow(timerIllustration());
      const timeBounds = boxOfNow(countdown());

      expect(timeBounds.top + timeBounds.height / 2).toBeCloseTo(
        dialBounds.top + dialBounds.height / 2,
        0,
      );
      expect(litMarkers(timerStage())).toBe(1);

      returnToTabAt(minutesAfter(SCHEDULE, PARTWAY));

      await expect.element(countdown()).toHaveTextContent("25:00");

      const HalfDial = 7;

      expect(litMarkers(timerStage())).toBe(HalfDial);

      returnToTabAt(minutesAfter(SCHEDULE, SCHEDULE.workMinutes));

      await expect.element(phaseHeading("Break")).toBeVisible();
      expect(litMarkers(timerStage())).toBe(1);
    },
  );

  test("the hourglass drains, fills, and resets with the next period", {
    tags: ["visual-pointer"],
  }, async () => {
    await setViewport({ width: PHONE_WIDTH, height: HEIGHT });
    const { returnToTabAt } = await renderTimer(SCHEDULE);
    const { top, bottom } = sand();
    await settled();

    expect(boxOfNow(countdown()).top).toBeGreaterThan(
      boxOfNow(timerIllustration()).bottom,
    );

    const fullTop = sandHeight(top);

    expect(fullTop).toBeGreaterThan(0);
    expect(sandHeight(bottom)).toBe(0);

    returnToTabAt(minutesAfter(SCHEDULE, PARTWAY));

    await expect.element(countdown()).toHaveTextContent("25:00");
    expect(sandHeight(top)).toBeCloseTo(fullTop / 2);

    const halfBottom = sandHeight(bottom);

    expect(halfBottom).toBeGreaterThan(0);

    returnToTabAt(minutesAfter(SCHEDULE, SCHEDULE.workMinutes - 1));

    await expect.element(countdown()).toHaveTextContent("01:00");
    expect(sandHeight(top)).toBeLessThan(fullTop / 2);
    expect(sandHeight(bottom)).toBeGreaterThan(halfBottom);

    returnToTabAt(minutesAfter(SCHEDULE, SCHEDULE.workMinutes));

    await expect.element(phaseHeading("Break")).toBeVisible();
    expect(sandHeight(top)).toBe(fullTop);
    expect(sandHeight(bottom)).toBe(0);

    returnToTabAt(
      minutesAfter(SCHEDULE, SCHEDULE.workMinutes + SCHEDULE.breakMinutes / 2),
    );

    await expect.element(countdown()).toHaveTextContent("05:00");
    expect(sandHeight(top)).toBeCloseTo(fullTop / 2);
    expect(sandHeight(bottom)).toBeCloseTo(halfBottom);
  });

  test.each([
    { width: 320, height: 568 },
    { width: 360, height: 640 },
    { width: 390, height: 667 },
  ])(
    "the hourglass readout fits a short $width × $height phone",
    { tags: ["visual-pointer"] },
    async ({ width, height }) => {
      await setViewport({ width, height });
      await renderTimer(SCHEDULE, minutesAfter(SCHEDULE, PARTWAY));
      const next = page
        .getByText(TIMER_COPY.next("break"), { exact: true })
        .element();
      const time = countdown().element();
      const edgeList = 16;
      const readableNumberSize = 64;
      await settled();

      expect(boxOfNow(time).top).toBeGreaterThanOrEqual(0);
      expect(boxOfNow(time).bottom).toBeLessThanOrEqual(height - edgeList);
      expect(boxOfNow(next).bottom).toBeLessThanOrEqual(height - edgeList);
      expect(
        Number.parseFloat(getComputedStyle(time).fontSize),
      ).toBeGreaterThanOrEqual(readableNumberSize);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    },
  );
});
