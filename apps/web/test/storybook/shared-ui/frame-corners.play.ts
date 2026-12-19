/** @module-tag visual-pointer */
import type { StoryContext } from "storybook/internal/csf";
import {
  FRAME,
  NESTED,
} from "../../../stories/shared-ui/frame-corners.fixture.ts";
import { frameCorners } from "../../support/parts/frame/browser.ts";
import { settle } from "../../support/stable/in-page.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"];

const SUBPIXEL_TOLERANCE = 0.005;

function near(actual: number, expected: number, label: string): void {
  requireTestCondition(
    Math.abs(actual - expected) < SUBPIXEL_TOLERANCE,
    `${label}: expected ${expected}px, got ${actual}px`,
  );
}

function featureCornerSize(): number {
  const probe = document.createElement("div");
  probe.style.width = "var(--orn-corner-feature-size)";
  document.body.append(probe);
  try {
    return probe.getBoundingClientRect().width;
  } finally {
    probe.remove();
  }
}

async function checkCorners({ canvas }: StoryContext): Promise<void> {
  await settle();
  const frame = frameCorners(canvas.getByRole("region", { name: FRAME }));
  const nested = frameCorners(canvas.getByRole("region", { name: NESTED }));
  const size = featureCornerSize();
  const inside = frame.corners.getBoundingClientRect();
  requireTestCondition(
    size > 0,
    "This theme gives the feature panel corner ornaments",
  );
  requireTestCondition(
    [...frame.each.keys()].join(",") === CORNERS.join(","),
    "The feature panel has four corner ornaments in order",
  );

  for (const [name, corner] of frame.each) {
    const { width, height } = corner.getBoundingClientRect();
    near(width, size, `${name} width`);
    near(height, size, `${name} height`);
  }
  const upper = frame.each.get("top-left");
  const lower = frame.each.get("bottom-right");
  requireTestCondition(
    upper !== undefined && lower !== undefined,
    "Both opposite corners exist",
  );
  const topLeft = upper.getBoundingClientRect();
  const bottomRight = lower.getBoundingClientRect();
  near(topLeft.left, inside.left, "Left edge");
  near(topLeft.top, inside.top, "Top edge");
  near(bottomRight.right, inside.right, "Right edge");
  near(bottomRight.bottom, inside.bottom, "Bottom edge");

  requireTestCondition(
    nested.each.size === CORNERS.length &&
      [...nested.each.values()].every(
        (corner) => corner.getBoundingClientRect().width === 0,
      ),
    "The nested panel draws no corner ornaments",
  );
}

export { checkCorners };
