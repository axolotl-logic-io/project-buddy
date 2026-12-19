import type { JSX } from "react";
import { ParagraphEditor } from "@/client/features/essays/paragraph-editor.tsx";
import type { CitationCollection } from "@/shared/domain/essays/citation.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import type { ParagraphView } from "@/shared/presentation/essays/paragraph.ts";
import { grimoireIdFixture } from "../../../test/support/id-fixtures.ts";

const GRIMOIRE = grimoireIdFixture();

const ESSAY = PASSAGE_ID.parse(crypto.randomUUID());
function paragraphEditorFixture({
  current,
  collections,
}: {
  readonly current: ParagraphView;
  readonly collections: readonly CitationCollection[];
}): JSX.Element {
  return (
    <ParagraphEditor
      address={{ questId: GRIMOIRE, essayId: ESSAY }}
      title="Floods and memory"
      target={{ id: current.id }}
      view={{
        paragraphs: [current],
        current,
        index: 0,
        section: current.section,
        sectionId: null,
        sections: [],
        canJoin: false,
        collections,
      }}
    />
  );
}

export { paragraphEditorFixture };
