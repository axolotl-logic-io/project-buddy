/** @module-tag discoverability */
import { HomePlaces } from "@/server/views/home/home-places.tsx";
import preview from "../../../.storybook/preview.tsx";
import { checkDefault } from "../../../test/storybook/features/home/home-places.play.ts";

import { homePlacesFixture } from "../../fixtures/components/home-places.fixture.tsx";

const meta = preview.meta({
  title: "Features/Home/Places",
  component: HomePlaces,
  tags: ["autodocs"],
});

// The Home links and their order are part of use_case_home_streaks.
export const Default = meta.story({
  render: homePlacesFixture,
  play: checkDefault,
});
