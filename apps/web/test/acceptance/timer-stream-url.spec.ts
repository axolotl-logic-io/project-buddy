import { expect } from "@playwright/test";
import { THEME_COPY } from "@/ui/copy/theme.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { timerPreferences } from "../support/parts/timer-preferences/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { named } from "../support/stable/named.ts";
import { click, fill, open, select } from "../support/stable/playwright.ts";

const STARTED_TIMER = "/timer/52/7/1760000000000";
const PHONE_WIDTH = 320;
const PHONE_HEIGHT = 568;
const FOCUS_LINK = /\/timer\/35\/8\/0\?mode=focus&theme=soot-brass$/u;
const GENERATED_FROM_TIMER =
  /\/timer\/52\/7\/1760000000000\?mode=focus&theme=dark$/u;

test.describe("use_case_timer_stream_url", () => {
  test("setup generates a Focus URL with custom lengths and theme", {
    tag: "@webkit",
  }, async ({ page }) => {
    await page.setViewportSize({ width: PHONE_WIDTH, height: PHONE_HEIGHT });
    await open(page, "/timer");
    await click(page.getByRole(...named("button", TIMER_COPY.makeStreamUrl)));
    const generator = page.getByRole(
      ...named("dialog", TIMER_COPY.makeStreamUrl),
    );
    const work = generator.getByRole(
      ...named("spinbutton", TIMER_COPY.streamWork),
    );
    const rest = generator.getByRole(
      ...named("spinbutton", TIMER_COPY.streamBreak),
    );
    const theme = generator.getByRole(
      ...named("combobox", TIMER_COPY.streamTheme),
    );
    const url = generator.getByRole(...named("textbox", TIMER_COPY.streamUrl));
    const copy = generator.getByRole(...named("button", TIMER_COPY.streamCopy));

    await fill(work, "0");
    await expect(copy).toBeDisabled();
    await expect(url).toBeEmpty();
    await fill(work, "35");
    await fill(rest, "8");
    await select(theme, { label: THEME_COPY.modes["soot-brass"] });

    await expect(theme).toHaveValue(THEME_COPY.modes["soot-brass"]);
    await expect(generator.getByRole("timer")).toHaveCSS(
      "color",
      "rgb(238, 228, 210)",
    );
    await expect(generator.getByRole("timer")).toHaveText("35:00");
    await expect(url).toHaveValue(FOCUS_LINK);
    await expect(copy).toBeEnabled();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(PHONE_WIDTH);
    await click(generator.getByRole(...named("link", TIMER_COPY.streamOpen)));
    await expect(page).toHaveURL(FOCUS_LINK);
    await expect(page.getByRole("timer")).toBeVisible();
    await expect(timerPreferences.trigger(page)).toBeHidden();
    await expect(page.getByRole("main")).toHaveCSS(
      "color",
      "rgb(238, 228, 210)",
    );
  });

  test("the Timer preferences generator keeps the schedule's fixed start", {
    tag: "@navigation-context",
  }, async ({ page }) => {
    await open(page, STARTED_TIMER);
    const preferences = await timerPreferences.open(page);
    await click(
      preferences.getByRole(...named("button", TIMER_COPY.makeStreamUrl)),
    );
    const generator = page.getByRole(
      ...named("dialog", TIMER_COPY.makeStreamUrl),
    );
    await expect(generator).toBeVisible();
    await expect(page).toHaveURL(STARTED_TIMER);
    await select(
      generator.getByRole(...named("combobox", TIMER_COPY.streamTheme)),
      { label: THEME_COPY.modes.dark },
    );
    await expect(
      generator.getByRole(...named("textbox", TIMER_COPY.streamUrl)),
    ).toHaveValue(GENERATED_FROM_TIMER);
  });
});
