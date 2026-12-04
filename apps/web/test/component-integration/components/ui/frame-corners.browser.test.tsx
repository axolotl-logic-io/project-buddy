// A framed box's corner ornaments sit in its corners, each a small box of
// the appearance's corner size, so the browser masks only the ornaments. A
// panel inside another frame is a plain box, with no corners.

import type { JSX } from "react";
import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { FrameCorners } from "@/components/ui/frame-corners.tsx";
import { THEME_IDS, THEME_MODES } from "@/themes/themes.ts";
import { frameCorners } from "../../../support/parts/frame/browser.ts";
import { boxOf, boxOfNow } from "../../../support/stable/browser.ts";
import { named } from "../../../support/stable/named.ts";
import { applyTheme } from "../../themes/theme-test-kit.ts";

const FRAME_NAME = "Framed";
const NESTED_NAME = "Nested";

// A feature panel holding a panel of its own.
function framed(): JSX.Element {
  return (
    <section aria-label={FRAME_NAME} className="panel" data-frame="feature">
      <FrameCorners />
      <section aria-label={NESTED_NAME} className="panel">
        <FrameCorners />
      </section>
    </section>
  );
}

// The appearance's corner size for a feature panel, in pixels.
async function featureCornerSize(): Promise<number> {
  const probe = document.createElement("div");
  probe.style.width = "var(--orn-corner-feature-size)";
  document.body.append(probe);
  const { width } = await boxOf(probe);
  probe.remove();
  return width;
}

describe("frame corners", () => {
  describe("use_case_choose_theme", () => {
    describe.each(THEME_IDS)("the %s theme", (themeId) => {
      test.each(THEME_MODES)(
        "in %s mode, each corner ornament sits in its corner",
        { tags: ["visual-pointer"] },
        async (mode) => {
          applyTheme(themeId, mode);
          await render(framed());
          const frame = frameCorners(
            page.getByRole(...named("region", FRAME_NAME)).element(),
          );
          const nested = frameCorners(
            page.getByRole(...named("region", NESTED_NAME)).element(),
          );
          const size = await featureCornerSize();
          // Settled once by measuring the size, the corners are sampled at once.
          const inside = boxOfNow(frame.corners);
          const boxes = new Map(
            [...frame.each].map(([name, corner]) => [name, boxOfNow(corner)]),
          );

          expect(size).toBeGreaterThan(0);
          expect([...boxes.keys()]).toStrictEqual([
            "top-left",
            "top-right",
            "bottom-left",
            "bottom-right",
          ]);

          for (const box of boxes.values()) {
            expect(box.width).toBeCloseTo(size);
            expect(box.height).toBeCloseTo(size);
          }

          expect(boxes.get("top-left")?.left).toBeCloseTo(inside.left);
          expect(boxes.get("top-left")?.top).toBeCloseTo(inside.top);
          expect(boxes.get("bottom-right")?.right).toBeCloseTo(inside.right);
          expect(boxes.get("bottom-right")?.bottom).toBeCloseTo(inside.bottom);
          expect(
            [...nested.each.values()].map((corner) => boxOfNow(corner).width),
          ).toStrictEqual([0, 0, 0, 0]);
        },
      );
    });
  });
});
