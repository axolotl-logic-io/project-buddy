import type { JSX } from "react";
import { EditablePassage } from "@/client/features/passages/editable-passage.tsx";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import { TALLY_GRIMOIRE, TALLY_PASSAGE_ID } from "./tally-grimoire.fixture.ts";

const PASSAGE: Passage = {
  id: TALLY_PASSAGE_ID,
  position: 1,
  name: "Counts",
  type: "tally",
  version: 2,
};
function editablePassageFixture({
  CONTENTS,
}: {
  readonly CONTENTS: readonly Spell[];
}): JSX.Element {
  return (
    <EditablePassage
      view="page"
      questId={TALLY_GRIMOIRE.quest.id}
      list={PASSAGE}
      contents={CONTENTS}
      moveGrimoires={[]}
      tallies={TALLY_GRIMOIRE}
    />
  );
}

export { editablePassageFixture };
