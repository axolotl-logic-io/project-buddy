/** @module-tag keyboard-focus */
import { ExportPage } from "@/client/features/essays/export-page.tsx";
import preview from "../../../.storybook/preview.tsx";
import { checkSectionHeadings } from "../../../test/storybook/features/essays/export-page.play.ts";
import {
  EXPORT_ADDRESS,
  EXPORT_ESSAY,
  exportPageFixture,
} from "./export-page.fixture.tsx";

const meta = preview.meta({
  title: "Features/Essays/Export Page",
  component: ExportPage,
  tags: ["autodocs"],
  args: { address: EXPORT_ADDRESS, essay: EXPORT_ESSAY },
});

export const SectionHeadings = meta.story({
  render: exportPageFixture,
  play: checkSectionHeadings,
});
