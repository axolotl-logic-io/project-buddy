import type { JSX } from "react";
import { ParagraphEditor } from "@/client/features/essays/paragraph-editor.tsx";
import type { PassageId } from "@/shared/domain/passages/passage.ts";
import type { ParagraphView } from "@/shared/presentation/essays/paragraph.ts";
import { grimoireIdFixture } from "../../../test/support/id-fixtures.ts";

const GRIMOIRE = grimoireIdFixture();
function paragraphEditorFixture({
  essayId,
  current,
  first,
  before,
  after,
}: {
  readonly essayId: PassageId;
  readonly current: ParagraphView;
  readonly first: ParagraphView;
  readonly before: ParagraphView;
  readonly after: ParagraphView;
}): JSX.Element {
  return (
    <ParagraphEditor
      address={{ questId: GRIMOIRE, essayId }}
      title="Rivers Remembered"
      target={{ id: current.id }}
      view={{
        paragraphs: [first, before, current, after],
        current,
        index: 2,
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
