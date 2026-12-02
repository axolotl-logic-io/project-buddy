import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { Icon } from "@/components/ui/icon.tsx";
import { decorativeIcon } from "../../../support/parts/icon/browser.ts";
import { boxOf, tabForward } from "../../../support/stable/browser.ts";
import { named } from "../../../support/stable/named.ts";
import { applyTheme } from "../../themes/theme-test-kit.ts";

const ORDINARY_ICON_SIZE_PX = 16;
const NEXT_CONTROL = "Next";

const ICON_LABEL = "Tasks";
const SYMBOLS = [
  { name: "checklist", label: ICON_LABEL },
  { name: "pencil", label: "Edit" },
] as const;

describe("icon", () => {
  test.each(["light", "dark"] as const)(
    "ordinary icons fit 16 px and leave control names and keyboard focus intact in %s mode",
    { tags: ["product-outcome"] },
    async (mode) => {
      applyTheme("parchment", mode);
      await render(
        <div>
          {SYMBOLS.map(({ name, label }) => (
            <button key={name} type="button" className="icon-line">
              <Icon name={name} />
              {label}
            </button>
          ))}
          <button type="button">{NEXT_CONTROL}</button>
        </div>,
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
        expect(svg?.getAttribute("aria-hidden")).toBe("true");
        expect(svg?.getAttribute("focusable")).toBe("false");
        expect(svg && getComputedStyle(svg).stroke).toBe(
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
