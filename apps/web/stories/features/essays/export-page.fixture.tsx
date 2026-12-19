import type { ComponentProps, JSX } from "react";
import { ExportPage } from "@/client/features/essays/export-page.tsx";
import type { EssayAddress } from "@/shared/contracts/essays/essay-address.ts";
import type { EssayExport } from "@/shared/domain/essays/essay-export.ts";
import { NODE_ID } from "@/shared/domain/essays/outline.ts";
import {
  grimoireIdFixture,
  passageIdFixture,
} from "../../../test/support/id-fixtures.ts";

const EXPORT_ADDRESS: EssayAddress = {
  questId: grimoireIdFixture(),
  essayId: passageIdFixture(),
};

const EXPORT_ESSAY: EssayExport = {
  title: "River towns",
  body: [
    {
      id: NODE_ID.parse(crypto.randomUUID()),
      kind: "section",
      depth: 1,
      text: "Floods",
    },
    {
      id: NODE_ID.parse(crypto.randomUUID()),
      kind: "paragraph",
      text: "The river rose each spring.",
    },
  ],
  omitted: [],
  worksCited: [
    {
      key: "delta-voices",
      entry: [
        { text: "Lee, Ana. ", italic: false },
        { text: "Delta Voices", italic: true },
        { text: ", 2004.", italic: false },
      ],
    },
  ],
};

function exportPageFixture(
  args: ComponentProps<typeof ExportPage> = {
    address: EXPORT_ADDRESS,
    essay: EXPORT_ESSAY,
  },
): JSX.Element {
  return <ExportPage {...args} />;
}

export { EXPORT_ADDRESS, EXPORT_ESSAY, exportPageFixture };
