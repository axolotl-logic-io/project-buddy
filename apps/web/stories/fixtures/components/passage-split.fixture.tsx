import type { JSX } from "react";
import { EditablePassage } from "@/client/features/passages/editable-passage.tsx";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { grimoireIdFixture } from "../../../test/support/id-fixtures.ts";

const GRIMOIRE_ID = grimoireIdFixture();

const PASSAGE: Passage = {
  id: PASSAGE_ID.parse(crypto.randomUUID()),
  position: 0,
  name: "Errands",
  type: "task",
  version: 3,
};
function editablePassageFixture({
  contents,
}: {
  readonly contents: readonly Spell[];
}): JSX.Element {
  return (
    <EditablePassage
      view="page"
      questId={GRIMOIRE_ID}
      list={PASSAGE}
      contents={contents}
      moveGrimoires={[]}
    />
  );
}

export { editablePassageFixture, GRIMOIRE_ID, PASSAGE };
