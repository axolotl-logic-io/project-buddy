import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import { commands, page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { AppearanceChoices } from "@/components/appearance-choices.tsx";
import { DEFAULT_THEME_ATTRIBUTES } from "@/themes/theme-choice.ts";
import { THEME_MODES } from "@/themes/themes.ts";
import { THEME_COPY } from "@/ui/copy/theme.ts";
import {
  boxOf,
  boxOfNow,
  NARROWEST_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";

const TARGET_SIZE = 44;

describe("appearance choices", () => {
  beforeAll(() => commands.serveAppearancePreference());

  beforeEach(async () => {
    for (const [name, value] of Object.entries(DEFAULT_THEME_ATTRIBUTES)) {
      document.documentElement.setAttribute(name, value);
    }
    await setViewport(NARROWEST_VIEWPORT);
  });

  afterEach(async () => {
    if ("cookieStore" in globalThis) {
      await globalThis.cookieStore.delete("theme");
    }
  });

  test.each(THEME_MODES)(
    "a tap names, selects and saves %s at 320 px",
    { tags: ["visual-pointer"] },
    async (mode) => {
      await render(<AppearanceChoices settings={true} />);
      const name = THEME_COPY.modes[mode];
      const radio = page.getByRole(...named("radio", name));
      await commands.tap(
        page.getByRole(...named("radio", THEME_COPY.modes["soot-brass"]))
          .selector,
      );
      await commands.tap(radio.selector);

      await expect.element(radio).toBeChecked();
      await expect.element(radio).toHaveFocus();

      const tooltip = page.getByRole(...named("tooltip", name));

      await expect.element(tooltip).toBeVisible();

      const bounds = await boxOf(tooltip);

      expect(bounds.left).toBeGreaterThanOrEqual(0);
      expect(bounds.right).toBeLessThanOrEqual(NARROWEST_VIEWPORT.width);

      const target = boxOfNow(radio);

      expect(target.width).toBeGreaterThanOrEqual(TARGET_SIZE);
      expect(target.height).toBeGreaterThanOrEqual(TARGET_SIZE);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        NARROWEST_VIEWPORT.width,
      );
      await expect
        .poll(() => document.cookie.split("; "))
        .toContain(`theme=parchment.${mode}`);
    },
  );
});
