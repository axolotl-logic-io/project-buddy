import type { JSX } from "react";
import { ParagraphEditor } from "@/client/features/essays/paragraph-editor.tsx";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import type { ParagraphView } from "@/shared/presentation/essays/paragraph.ts";
import { grimoireIdFixture } from "../../../test/support/id-fixtures.ts";

function paragraphEditorFixture({
  current,
}: {
  readonly current: ParagraphView;
}): JSX.Element {
  return (
    <ParagraphEditor
      address={{
        questId: grimoireIdFixture(),
        essayId: PASSAGE_ID.parse(crypto.randomUUID()),
      }}
      title="Rivers Remembered"
      target={{ id: current.id }}
      view={{
        paragraphs: [current],
        current,
        index: 0,
        section: current.section,
        sectionId: null,
        sections: [],
        canJoin: false,
        collections: [],
      }}
    />
  );
}

export { paragraphEditorFixture };
