import type { JSX } from "react";
import { ParagraphEditor } from "@/client/features/essays/paragraph-editor.tsx";
import { NODE_ID, type OutlineNode } from "@/shared/domain/essays/outline.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import type { ParagraphView } from "@/shared/presentation/essays/paragraph.ts";
import { grimoireIdFixture } from "../../../test/support/id-fixtures.ts";

const GRIMOIRE = grimoireIdFixture();

const ESSAY = PASSAGE_ID.parse(crypto.randomUUID());

const FLOODS: Extract<OutlineNode, { kind: "section" }> = {
  id: NODE_ID.parse(crypto.randomUUID()),
  kind: "section",
  parentId: null,
  name: "Floods",
};

const AFTERMATH: Extract<OutlineNode, { kind: "section" }> = {
  id: NODE_ID.parse(crypto.randomUUID()),
  kind: "section",
  parentId: null,
  name: "Aftermath",
};
function paragraphEditorFixture({
  current,
}: {
  readonly current: ParagraphView;
}): JSX.Element {
  return (
    <ParagraphEditor
      address={{ questId: GRIMOIRE, essayId: ESSAY }}
      title="Rivers Remembered"
      target={{ id: current.id }}
      view={{
        paragraphs: [current],
        current,
        index: 0,
        section: current.section,
        sectionId: FLOODS.id,
        sections: [FLOODS, AFTERMATH],
        canJoin: false,
        collections: [],
      }}
    />
  );
}

export { AFTERMATH, FLOODS, paragraphEditorFixture };
