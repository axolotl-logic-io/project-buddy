/** @module-tag discoverability */
import { Panel } from "@/shared/presentation/ui/panel.tsx";
import { Heading } from "@/shared/presentation/ui/typography.tsx";
import preview from "../../.storybook/preview.tsx";
import {
  checkDefault,
  checkSection,
} from "../../test/storybook/shared-ui/panel.play.ts";
import { DESCRIPTION, ref, SECTION_LABEL } from "./panel.fixture.ts";

const meta = preview.meta({
  title: "Shared UI/Panel",
  component: Panel,
  tags: ["autodocs"],
  args: {
    children: (
      <>
        <Heading>Garden grimoire</Heading>
        <p>{DESCRIPTION}</p>
      </>
    ),
  },
});

export const Default = meta.story({
  args: { ref },
  play: checkDefault,
});

export const Feature = meta.story({
  args: { emphasis: "feature" },
});

export const Section = meta.story({
  args: { as: "section", "aria-label": SECTION_LABEL },
  play: checkSection,
});
