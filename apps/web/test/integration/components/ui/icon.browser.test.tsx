import { ICON_LABEL, SYMBOLS, NEXT_CONTROL, iconFixture } from "../../../../stories/fixtures/components/ui/icon.fixture.tsx";
import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { THEMES } from "@/shared/presentation/themes/themes.ts";
import { applyTheme } from "../../themes/theme-test-kit.ts";
import { decorativeIcon } from "../../../support/parts/icon/browser.ts";
import { boxOf, tabForward } from "../../../support/stable/browser.ts";
import { named } from "../../../support/stable/named.ts";

const ORDINARY_ICON_SIZE_PX = 16;





describe("icon", () => {
  test.each(THEMES)(
    "ordinary icons fit 16 px and leave control names and keyboard focus intact in %s",
    async (theme) => {
      expect.hasAssertions();

      applyTheme(theme);
      await render(
        iconFixture(),
      );
      page
        .getByRole(...named("button", ICON_LABEL))
        .element()
        .focus();
      await SYMBOLS.reduce(async (previous, { label }) => {
        await previous;
        const button = page.getByRole(...named("button", label));

        await expect.element(button).toBeVisible();
        await expect.element(button).toHaveAccessibleName(label);
        await expect.element(button).toHaveFocus();

        const svg = decorativeIcon(button.element());

        expect(svg).not.toBeNull();

        if (svg === null) {
          throw new Error("The icon has no SVG");
        }
        const { width, height } = await boxOf(svg);

        expect(width).toBe(ORDINARY_ICON_SIZE_PX);
        expect(height).toBe(ORDINARY_ICON_SIZE_PX);
        expect(svg).toHaveAttribute("aria-hidden", "true");
        expect(svg).toHaveAttribute("focusable", "false");
        expect(getComputedStyle(svg).stroke).toBe(
          getComputedStyle(button.element()).color,
        );

        await tabForward();
      }, Promise.resolve());

      await expect
        .element(page.getByRole(...named("button", NEXT_CONTROL)))
        .toHaveFocus();
    },
  );
});
