/** @module-tag visual-pointer */
import { Panel } from "@/shared/presentation/ui/panel.tsx";
import preview from "../../.storybook/preview.tsx";
import { checkCorners } from "../../test/storybook/shared-ui/frame-corners.play.ts";
import { FRAME, NESTED } from "./frame-corners.fixture.ts";

const meta = preview.meta({
  title: "Shared UI/Frame Corners",
  component: Panel,
  args: {
    as: "section",
    "aria-label": FRAME,
    emphasis: "feature",
    children: (
      <Panel as="section" aria-label={NESTED} flat={true}>
        The grimoire's passages
      </Panel>
    ),
  },
});

export const IvoryVellum = meta.story({
  globals: { theme: "ivory-vellum" },
  play: checkCorners,
});

export const SootBrass = IvoryVellum.extend({
  globals: { theme: "soot-brass" },
});

export const EspressoLeather = IvoryVellum.extend({
  globals: { theme: "espresso-leather" },
});
